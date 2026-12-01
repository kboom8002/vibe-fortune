/**
 * rating-surface-kit v0.1.0 — 맞춤 시험 다섯 가지.
 *
 * 쓰는 법(스테이징 코어에만):
 *   CORE_BASE_URL=… CORE_SURFACE_ID=… CORE_SURFACE_SECRET=… CORE_REF_PREFIX=sagye: \
 *   npx tsx conformance.ts
 *
 * 주의
 * - 서비스가 "운영(active)" 상태여야 평정이 받아들여진다. 시험 상태(draft)에서는 403 surface_not_active가 온다.
 * - 시험용 자극 하나와 평정 한 건이 코어에 남는다. 끝에 자극을 내리지만 평정 기록은 지워지지 않는다.
 *   그래서 운영 코어에 돌리지 않는다.
 * - 2026-11-14 현재 실제 코어에 돌려 본 적이 없다.
 */
import { createCoreClient, makeRaterId } from './coreClient';

type Check = { id: string; pass: boolean; detail: string };

async function main() {
  const baseUrl = process.env.CORE_BASE_URL ?? '';
  const surfaceId = process.env.CORE_SURFACE_ID ?? '';
  const secret = process.env.CORE_SURFACE_SECRET ?? '';
  const prefix = process.env.CORE_REF_PREFIX ?? '';
  if (!baseUrl || !surfaceId || !secret || !prefix) {
    console.error('CORE_BASE_URL, CORE_SURFACE_ID, CORE_SURFACE_SECRET, CORE_REF_PREFIX가 필요합니다.');
    process.exit(2);
  }
  if (/prod|live/i.test(baseUrl) && process.env.CORE_ALLOW_PROD !== 'yes') {
    console.error('운영으로 보이는 주소입니다. 멈춥니다.');
    process.exit(2);
  }

  const client = createCoreClient({ baseUrl, surfaceId, secret, timeoutMs: 8000 });
  const wrong = createCoreClient({ baseUrl, surfaceId, secret: `${secret}-x`, timeoutMs: 8000 });
  const stamp = Date.now().toString(36);
  const ref = `${prefix}__conformance__/${stamp}`;
  const group = `${prefix}__conformance__@${stamp}`;
  const rater = makeRaterId(surfaceId, `conformance-${stamp}`, 'conformance-salt');
  const checks: Check[] = [];

  const imp = await client.importStimuli([
    { stimulus_ref: ref, group_ref: group, kind: 'text', title: 'conformance', rights_status: 'verified', rights_note: 'test' },
  ]);
  if (!imp.ok) {
    console.error(`자극 등록 실패: ${imp.status} ${imp.code} ${imp.message}`);
    process.exit(1);
  }

  // 1. 틀린 비밀값은 거절된다
  const c1 = await wrong.submitRating({ stimulusRef: ref, raterId: rater, scores: { v2: 0.333 }, formMode: 'seven' });
  checks.push({ id: '1 틀린 비밀값 거절', pass: !c1.ok && c1.status === 403, detail: c1.ok ? '받아들여짐' : `${c1.status} ${c1.code}` });

  // 5. 정상 평정 한 건(2번보다 먼저 보내야 한다)
  const c5 = await client.submitRating({ stimulusRef: ref, raterId: rater, scores: { v2: 0.333, s3: -0.333 }, formMode: 'seven', responseTimeMs: 9000 });
  checks.push({ id: '5 정상 평정 저장', pass: c5.ok && c5.status === 201, detail: c5.ok ? `${c5.status} ${c5.data.moderation_status}` : `${c5.status} ${c5.code}` });

  // 2. 같은 요청을 다시 보내면 한 번만 저장된다
  const c2 = await client.submitRating({ stimulusRef: ref, raterId: rater, scores: { v2: 0.333, s3: -0.333 }, formMode: 'seven', responseTimeMs: 9000 });
  const mine = await client.mine(rater);
  const count = mine.ok ? mine.data.ratings.filter((r) => r.stimulus_ref === ref).length : -1;
  checks.push({ id: '2 다시 보내기는 한 번만', pass: c2.ok && c2.data.idempotentReplay === true && count === 1, detail: `replay=${c2.ok ? c2.data.idempotentReplay : c2.code} count=${count}` });

  // 2b. 같은 평정자·같은 자극에 다른 값은 거절된다
  const c2b = await client.submitRating({ stimulusRef: ref, raterId: rater, scores: { v2: -1 }, formMode: 'seven' });
  checks.push({ id: '2b 같은 자극에 다른 값 거절', pass: !c2b.ok && c2b.status === 409, detail: c2b.ok ? '받아들여짐' : `${c2b.status} ${c2b.code}` });

  // 3. 남의 번호 머리는 거절된다
  const c3 = await client.submitRating({ stimulusRef: `zz-not-mine:${stamp}`, raterId: rater, scores: { v2: 0 }, formMode: 'seven' });
  checks.push({ id: '3 남의 번호 머리 거절', pass: !c3.ok && (c3.status === 400 || c3.status === 403), detail: c3.ok ? '받아들여짐' : `${c3.status} ${c3.code}` });

  // 4. 20명 미만 묶음에는 값이 없다
  const c4 = await client.groupAggregate(group);
  let leaked = false;
  if (c4.ok) {
    for (const s of Object.values(c4.data.axes ?? {})) {
      if (s && s.n < c4.data.min_n_threshold && (typeof s.value === 'number' || typeof s.mean === 'number')) leaked = true;
    }
  }
  checks.push({ id: '4 20명 미만은 값 없음', pass: (c4.ok && !leaked) || (!c4.ok && c4.status === 404), detail: c4.ok ? `human_n=${c4.data.human_n} leaked=${leaked}` : `${c4.status} ${c4.code}` });

  await client.withdrawStimulus(ref, 'conformance cleanup');

  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.id}  — ${c.detail}`);
  process.exit(checks.every((c) => c.pass) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
