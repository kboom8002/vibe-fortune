/**
 * rating-surface-kit v0.1.0 — 평정 코어(VBTI)를 부르는 서버 쪽 어댑터의 본보기.
 *
 * 정본: vbti/docs/m7-rating-core/kit/. 다른 레포는 이 파일을 복사해 쓰고 VERSION을 함께 적는다.
 * 2026-11-14에 읽은 VBTI의 실제 경로(src/app/api/v1/collect/*, stimuli/*, aggregates)에 맞췄다.
 * 실제 코어에 붙여 돌려 본 적은 없다. 붙이기 전에 conformance.ts를 먼저 돌린다.
 *
 * 규칙
 * - 서버에서만 쓴다. 비밀값이 브라우저 묶음에 들어가면 안 된다.
 * - 비밀값의 기본값을 두지 않는다. 없으면 createCoreClient가 던진다.
 * - 이 파일은 응답을 버리거나 고치지 않는다. 빠른 응답도 그대로 보낸다.
 */
import { createHash } from 'node:crypto';

export const KIT_VERSION = '0.1.0';

export type FormMode = 'slider' | 'seven';
export type Scores = Record<string, number>;

export interface CoreClientConfig {
  baseUrl: string;
  surfaceId: string;
  secret: string;
  timeoutMs?: number;
  axisSchemaVersion?: string;
  fetchImpl?: typeof fetch;
}

export interface StimulusImportItem {
  stimulus_ref: string;
  group_ref?: string | null;
  kind?: string;
  title?: string | null;
  body_text?: string | null;
  rights_status?: 'pending' | 'verified' | 'restricted' | 'unknown';
  rights_note?: string | null;
  license_url?: string | null;
  metadata?: Record<string, unknown>;
}

export interface RatingInput {
  stimulusRef: string;
  raterId: string;
  scores: Scores;
  formMode: FormMode;
  responseTimeMs?: number;
  isRetest?: boolean;
  retestPairId?: string;
  studyId?: string;
  /** 주지 않으면 (서비스, 평정자, 자극)에서 만든다. 재검사일 때는 날짜가 더해진다. */
  idempotencyKey?: string;
}

export interface StatValue {
  n: number;
  value?: number;
  mean?: number;
  sd?: number;
  [k: string]: unknown;
}

export type CoreResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; message: string; retryable: boolean };

/** 일곱 칸(1~7)을 −1~1로. 4가 0이다. null과 undefined는 뺀다("잘 모르겠어요"). */
export function sevenToUnit(values: Record<string, number | null | undefined>): Scores {
  const out: Scores = {};
  for (const [axis, v] of Object.entries(values)) {
    if (v === null || v === undefined) continue;
    if (!Number.isInteger(v) || v < 1 || v > 7) throw new Error(`seven-point value out of range: ${axis}=${v}`);
    out[axis] = Math.round(((v - 4) / 3) * 1000) / 1000;
  }
  return out;
}

/**
 * 평정자 열쇠. 원래 값(쿠키, 계정 번호)은 코어로 가지 않는다.
 * 소금은 서비스만 안다. 연구용 가명을 만드는 소금과 같은 값을 쓰지 않는다.
 */
export function makeRaterId(surfaceId: string, rawId: string, salt: string): string {
  if (!salt) throw new Error('rater salt is required');
  const h = createHash('sha256').update(`${surfaceId}\n${rawId}\n${salt}`).digest('hex');
  return `${surfaceId}_${h.slice(0, 48)}`;
}

/**
 * 코어는 "같은 평정자가 같은 자극에 두 번"을 스스로 막지 않는다(2026-11-14 기준).
 * 다시 보내기 열쇠를 (서비스, 평정자, 자극)으로 정해 두면
 * 같은 값의 두 번째 요청은 replay(200), 다른 값은 409 idempotency_conflict가 된다.
 */
export function makeIdempotencyKey(surfaceId: string, raterId: string, stimulusRef: string, retestDay?: string): string {
  const h = createHash('sha256').update(`${surfaceId}\n${raterId}\n${stimulusRef}\n${retestDay ?? ''}`).digest('hex');
  return `${surfaceId}-${h.slice(0, 40)}`;
}

export function createCoreClient(cfg: CoreClientConfig) {
  if (!cfg.baseUrl || !cfg.surfaceId || !cfg.secret) {
    throw new Error('core client is not configured (baseUrl, surfaceId, secret are required)');
  }
  const base = cfg.baseUrl.replace(/\/+$/, '');
  const timeoutMs = cfg.timeoutMs ?? 2000;
  const doFetch = cfg.fetchImpl ?? fetch;
  const axisSchemaVersion = cfg.axisSchemaVersion ?? '5.0-candidate-1';

  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, auth = true): Promise<CoreResult<T>> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = { accept: 'application/json' };
      if (auth) {
        headers['x-surface-id'] = cfg.surfaceId;
        headers['x-surface-secret'] = cfg.secret;
      }
      if (body !== undefined) headers['content-type'] = 'application/json';
      const res = await doFetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
        cache: 'no-store',
      });
      const json: any = await res.json().catch(() => null);
      if (res.ok) return { ok: true, status: res.status, data: json as T };
      const err = json?.error ?? json ?? {};
      return {
        ok: false,
        status: res.status,
        code: String(err.code ?? `http_${res.status}`),
        message: String(err.message ?? ''),
        retryable: res.status >= 500 || res.status === 429,
      };
    } catch (e) {
      return {
        ok: false,
        status: 0,
        code: (e as Error)?.name === 'AbortError' ? 'timeout' : 'network_error',
        message: (e as Error)?.message ?? '',
        retryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const q = (params: Record<string, string | number | undefined>) =>
    Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join('&');

  return {
    /** 자극 등록. 한 번에 100개까지. 내린(withdrawn) 자극은 다시 등록할 수 없다(409). */
    importStimuli: (items: StimulusImportItem[]) =>
      call<{ imported: number; updated: number }>('POST', '/api/v1/stimuli/import', { items }),

    /** 자극 내림. 되돌릴 수 없다. 잠깐 가리는 데 쓰지 않는다. 사유는 3자 이상. */
    withdrawStimulus: (stimulusRef: string, reason: string) =>
      call<unknown>('POST', `/api/v1/stimuli/${encodeURIComponent(stimulusRef)}/withdraw`, { reason }),

    /** 평정 보내기. 201 새로 저장, 200 같은 요청의 다시 보내기, 409 같은 열쇠에 다른 값. */
    submitRating: (input: RatingInput) => {
      const idempotency_key =
        input.idempotencyKey ??
        makeIdempotencyKey(
          cfg.surfaceId,
          input.raterId,
          input.stimulusRef,
          input.isRetest ? new Date().toISOString().slice(0, 10) : undefined
        );
      return call<{
        rating_id: string;
        moderation_status: string;
        idempotentReplay: boolean;
        flagsTriggered: string[];
        created_at: string;
      }>('POST', '/api/v1/collect/ratings', {
        idempotency_key,
        stimulus_ref: input.stimulusRef,
        rater_id: input.raterId,
        is_ai: false,
        axis_schema_version: axisSchemaVersion,
        form_mode: input.formMode,
        scores: input.scores,
        response_time_ms: input.responseTimeMs,
        study_id: input.studyId,
        is_retest: input.isRetest,
        retest_pair_id: input.retestPairId,
      });
    },

    /** 연구 동의. granted=false도 기록으로 보낸다. */
    recordConsent: (raterId: string, granted: boolean, scope = 'vibe_rating_research', version = '1.0') =>
      call<unknown>('POST', '/api/v1/collect/consent', { rater_id: raterId, consent_scope: scope, granted, version }),

    /** 이 평정자가 이 서비스에서 남긴 평정. "이미 남겼는가"도 여기서 본다. */
    mine: (raterId: string) =>
      call<{ count: number; ratings: Array<{ stimulus_ref: string; scores: Scores; created_at: string }> }>(
        'GET',
        `/api/v1/collect/mine?${q({ rater_id: raterId })}`
      ),

    /** 다음에 보여 줄 자극. 사람 수가 적은 것부터 온다. */
    assignments: (raterId: string, limit = 5) =>
      call<{ assignments: Array<{ stimulus_ref: string; kind: string; axes: string[] }> }>(
        'GET',
        `/api/v1/collect/assignments?${q({ rater_id: raterId, limit })}`
      ),

    /** 묶음 집계. 기준(20명)에 못 미친 축은 값 없이 n만 온다. 묶음이 없으면 404. */
    groupAggregate: (groupRef: string) =>
      call<{ group_ref: string; human_n: number; ai_n: number; min_n_threshold: number; axes: Record<string, StatValue> }>(
        'GET',
        `/api/v1/aggregates?${q({ group_ref: groupRef })}`,
        undefined,
        false
      ),

    stimulusAggregate: (stimulusRef: string) =>
      call<{ stimulus_ref: string; lifecycle_status: string; human_n: number; axes: Record<string, StatValue> }>(
        'GET',
        `/api/v1/aggregates?${q({ stimulus_ref: stimulusRef })}`,
        undefined,
        false
      ),

    /** 서비스 상태, 자극·평정 수. 시험 상태(draft)에서도 부를 수 있다. */
    status: () => call<{ status: string; conformance_passed: boolean }>('GET', '/api/v1/collect/status'),

    /** 코어가 이 서비스에 보낸(보내려는) 알림. 웹훅을 못 받을 때 이것을 주기적으로 읽는다. */
    outboundEvents: () =>
      call<{ events: Array<{ event_id: string; event_type: string; status: string; payload: unknown }> }>(
        'GET',
        '/api/v1/collect/outbox-status'
      ),

    /** 코어 쪽 설정 점검(네 항목). 동작 시험은 conformance.ts가 한다. */
    runCoreConfigCheck: () => call<{ passed: boolean; checks: unknown[] }>('POST', '/api/v1/collect/conformance'),
  };
}

export type CoreClient = ReturnType<typeof createCoreClient>;

/**
 * 보내지 못한 요청을 두는 보관함의 모양. 저장소는 레포마다 다르므로 인터페이스만 둔다.
 * 규칙: 보관함을 읽어 사람 수나 평균을 계산하지 않는다. 정한 기간이 지나면 지운다.
 */
export interface OutboxStore {
  put(item: { key: string; kind: 'rating' | 'consent' | 'withdraw' | 'import'; payload: unknown }): Promise<void>;
  takeBatch(limit: number): Promise<Array<{ key: string; kind: string; payload: unknown; attempts: number }>>;
  done(key: string): Promise<void>;
  failed(key: string, error: string): Promise<void>;
}

/** 평정을 보내고, 코어가 답하지 않았을 때만 보관함에 넣는다. 4xx는 넣지 않는다. */
export async function submitOrQueue(client: CoreClient, outbox: OutboxStore, surfaceId: string, input: RatingInput) {
  const key = input.idempotencyKey ?? makeIdempotencyKey(surfaceId, input.raterId, input.stimulusRef);
  const res = await client.submitRating({ ...input, idempotencyKey: key });
  if (!res.ok && res.retryable) {
    await outbox.put({ key, kind: 'rating', payload: { ...input, idempotencyKey: key } });
    return { queued: true as const, result: res };
  }
  return { queued: false as const, result: res };
}
