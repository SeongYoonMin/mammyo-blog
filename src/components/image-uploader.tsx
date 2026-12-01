"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelImageUpload,
  completeImageUpload,
  createImageUpload,
  renewImageUpload,
  type UploadFailure,
  type UploadTicket,
} from "@/app/admin/image-actions";
import { ImageProcessError, UploadHttpError, processImage, putWithProgress, type ProcessedImage } from "@/lib/image-process";

/*
 * 이미지 업로더 (docs/image-upload/01-plan.md 2.1 실패·재시도·취소 표).
 * 파일마다 변환 → 신청(create) → presigned PUT(XHR, 진행률·취소) → 확인(complete)을 돈다. 동시 2장.
 * - PUT 네트워크 오류·5xx·403(만료): 1초 뒤 자동 재시도 1회(0·403이면 URL 재발급). 그래도 실패하면 "재시도" 버튼.
 * - 변환·신청·확인 실패: 자리표시를 지우고 메시지를 남긴다. 로그인 만료면 로그인 링크.
 * - 취소: XHR abort → cancelImageUpload로 객체·행 삭제.
 */

export type UploadTarget = "content" | "cover";
export type UploadResult = { url: string; width: number; height: number };

type ItemStatus = "processing" | "uploading" | "finishing" | "error";
export type UploadItem = {
  id: string;
  name: string;
  target: UploadTarget;
  status: ItemStatus;
  /** 0~1 */
  progress: number;
  error?: string;
  /** 업로드 단계에서 실패해 같은 imageId로 다시 시도할 수 있음 */
  canRetry?: boolean;
  needsLogin?: boolean;
};

type Handlers = {
  /** 업로드가 끝나 공개 URL이 생김 */
  onSuccess: (id: string, target: UploadTarget, result: UploadResult) => void;
  /** 실패·취소로 자리표시를 지워야 함 */
  onRemove: (id: string, target: UploadTarget) => void;
};

type Job = { file: File; target: UploadTarget; processed?: ProcessedImage; imageId?: string; controller?: AbortController };

const MAX_CONCURRENT = 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";
let seq = 0;

export function useImageUploader(handlers: Handlers) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const jobs = useRef(new Map<string, Job>());
  const queue = useRef<string[]>([]);
  const running = useRef(0);
  const handlersRef = useRef(handlers);
  /** 작업이 끝날 때 다음 대기 항목을 시작하는 함수(자기 참조라 ref로 둔다) */
  const pumpRef = useRef<() => void>(() => {});
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const patch = useCallback((id: string, next: Partial<UploadItem>) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...next } : it)));
  }, []);
  const removeItem = useCallback((id: string) => {
    setItems((list) => list.filter((it) => it.id !== id));
  }, []);

  /** 실패: 자리표시까지 지우는 실패(remove)와 재시도 가능한 실패를 나눈다 */
  const failed = useCallback(
    (id: string, job: Job, message: string, opts: { canRetry?: boolean; needsLogin?: boolean } = {}) => {
      patch(id, { status: "error", error: message, canRetry: !!opts.canRetry, needsLogin: !!opts.needsLogin });
      if (!opts.canRetry) {
        jobs.current.delete(id);
        handlersRef.current.onRemove(id, job.target);
      }
    },
    [patch],
  );

  const actionFailed = useCallback(
    (id: string, job: Job, result: UploadFailure) => failed(id, job, result.message, { needsLogin: result.code === "unauthorized" }),
    [failed],
  );

  /** 변형 전부 PUT. 진행률은 바이트 합 기준 */
  const putAll = useCallback(
    async (id: string, job: Job, ticket: UploadTicket, signal: AbortSignal) => {
      const blobs = job.processed!.variants.map((v) => v.blob);
      const total = blobs.reduce((n, b) => n + b.size, 0);
      const loaded = blobs.map(() => 0);
      await Promise.all(
        ticket.uploads.map((u, i) =>
          putWithProgress(u.url, u.headers, blobs[i], (n) => {
            loaded[i] = n;
            patch(id, { progress: loaded.reduce((a, b) => a + b, 0) / total });
          }, signal),
        ),
      );
    },
    [patch],
  );

  const run = useCallback(
    async (id: string) => {
      const job = jobs.current.get(id);
      if (!job) return;
      const controller = new AbortController();
      job.controller = controller;
      try {
        // 1. 변환 (재시도 때는 이미 만든 결과를 쓴다)
        if (!job.processed) {
          patch(id, { status: "processing", progress: 0, error: undefined });
          try {
            job.processed = await processImage(job.file);
          } catch (e) {
            return failed(id, job, e instanceof ImageProcessError ? e.message : "이미지를 변환하지 못했습니다.");
          }
        }
        if (controller.signal.aborted) return;

        // 2. 신청 또는 재발급
        patch(id, { status: "uploading", progress: 0, error: undefined, canRetry: false });
        const request = () =>
          job.imageId
            ? renewImageUpload(job.imageId)
            : createImageUpload({
                mime: job.processed!.mime,
                variants: job.processed!.variants.map(({ width, height, blob }) => ({ width, height, bytes: blob.size })),
              });
        let ticket = await request();
        if (!ticket.ok) return actionFailed(id, job, ticket);
        job.imageId = ticket.imageId;
        if (controller.signal.aborted) return;

        // 3. PUT (자동 재시도 1회)
        for (let attempt = 0; ; attempt++) {
          try {
            await putAll(id, job, ticket, controller.signal);
            break;
          } catch (e) {
            if (isAbort(e)) return;
            const status = e instanceof UploadHttpError ? e.status : 0;
            const retryable = status === 0 || status === 403 || status >= 500;
            if (attempt > 0 || !retryable) {
              return failed(id, job, `업로드하지 못했습니다(${e instanceof Error ? e.message : "알 수 없는 오류"}).`, { canRetry: true });
            }
            await sleep(1000);
            if (controller.signal.aborted) return;
            if (status === 0 || status === 403) {
              // 만료된 presigned URL은 브라우저에서 CORS 오류(상태 0)로 보이므로 재발급한다
              ticket = await renewImageUpload(job.imageId);
              if (!ticket.ok) return actionFailed(id, job, ticket);
            }
            patch(id, { progress: 0 });
          }
        }

        // 4. 확인
        patch(id, { status: "finishing", progress: 1 });
        const done = await completeImageUpload(job.imageId);
        if (!done.ok) return actionFailed(id, job, done);
        jobs.current.delete(id);
        removeItem(id);
        handlersRef.current.onSuccess(id, job.target, done);
      } catch (e) {
        if (!isAbort(e)) failed(id, job, "업로드 중 오류가 났습니다. 다시 시도해 주세요.", { canRetry: !!job.imageId });
      }
    },
    [actionFailed, failed, patch, putAll, removeItem],
  );

  const pump = useCallback(() => {
    while (running.current < MAX_CONCURRENT && queue.current.length > 0) {
      const id = queue.current.shift()!;
      running.current++;
      void run(id).finally(() => {
        running.current--;
        pumpRef.current();
      });
    }
  }, [run]);
  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);

  /** 파일들을 대기열에 넣고 항목 id를 돌려준다(호출 측이 자리표시를 넣는 데 쓴다) */
  const add = useCallback(
    (files: File[], target: UploadTarget) => {
      const ids = files.map((file) => {
        const id = `u${Date.now().toString(36)}${(seq++).toString(36)}`;
        jobs.current.set(id, { file, target });
        queue.current.push(id);
        return id;
      });
      setItems((list) => [
        ...list,
        ...ids.map((id, i) => ({ id, name: files[i].name || "붙여넣은 이미지", target, status: "processing" as const, progress: 0 })),
      ]);
      pump();
      return ids;
    },
    [pump],
  );

  const retry = useCallback(
    (id: string) => {
      if (!jobs.current.has(id)) return;
      patch(id, { status: "uploading", progress: 0, error: undefined, canRetry: false });
      queue.current.push(id);
      pump();
    },
    [patch, pump],
  );

  const cancel = useCallback(
    (id: string) => {
      const job = jobs.current.get(id);
      removeItem(id);
      queue.current = queue.current.filter((q) => q !== id);
      if (!job) return;
      jobs.current.delete(id);
      job.controller?.abort();
      if (job.imageId) void cancelImageUpload(job.imageId);
      handlersRef.current.onRemove(id, job.target);
    },
    [removeItem],
  );

  return { items, add, retry, cancel, dismiss: removeItem };
}

const statusText: Record<ItemStatus, string> = {
  processing: "변환 중",
  uploading: "업로드 중",
  finishing: "확인 중",
  error: "실패",
};

const smallButton =
  "h-8 rounded-full px-3 text-[12px] font-medium transition-colors bg-chip text-fg hover:bg-chip-hover disabled:opacity-60";

/** 업로드 중인 파일 목록(파일명·진행률·취소·재시도) */
export function UploadList({
  items,
  onCancel,
  onRetry,
  onDismiss,
}: {
  items: UploadItem[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="이미지 업로드" aria-live="polite" className="space-y-2">
      {items.map((it) => (
        <li
          key={it.id}
          data-upload-status={it.status}
          className={`rounded-xl border px-3 py-2 text-[13px] ${it.status === "error" ? "border-red-500/40 bg-red-500/[0.05]" : "border-hairline bg-elevated"}`}
        >
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate" title={it.name}>
              {it.name}
            </span>
            <span className="shrink-0 text-muted">
              {statusText[it.status]}
              {it.status === "uploading" && ` ${Math.round(it.progress * 100)}%`}
            </span>
            {it.status === "error" && it.canRetry && (
              <button type="button" className={smallButton} onClick={() => onRetry(it.id)}>
                재시도
              </button>
            )}
            {it.status === "error" && !it.canRetry ? (
              <button type="button" className={smallButton} aria-label={`${it.name} 알림 닫기`} onClick={() => onDismiss(it.id)}>
                닫기
              </button>
            ) : (
              <button type="button" className={smallButton} aria-label={`${it.name} 업로드 취소`} onClick={() => onCancel(it.id)}>
                취소
              </button>
            )}
          </div>
          {it.status !== "error" && (
            <progress
              className="mt-1.5 block h-1 w-full overflow-hidden rounded-full accent-brand"
              value={it.status === "processing" ? undefined : it.progress}
              max={1}
              aria-label={`${it.name} 진행률`}
            />
          )}
          {it.error && (
            <p role="alert" className="mt-1 text-[12px] text-red-600 dark:text-red-400">
              {it.error}
              {it.needsLogin && (
                <>
                  {" "}
                  <Link href="/admin/login" className="underline underline-offset-2">
                    로그인
                  </Link>
                </>
              )}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
