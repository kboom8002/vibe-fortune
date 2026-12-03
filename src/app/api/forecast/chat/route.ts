import { NextRequest, NextResponse } from 'next/server';
import { ChatRequestSchema } from '@/schemas/chat.schema';
import { checkInputSafety, checkOutputSafety, type SafetyFlag } from '@/lib/safety';
import { SentenceSafetyBuffer } from '@/lib/safety/stream-buffer';
import { resolveActiveChatProviderConfig, resolveOpenAITemperature } from '@/lib/llm/provider';
import { requireAuthenticatedUser } from '@/lib/auth/guard';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedUser(req, {
      scope: 'forecast_chat',
      enforceAnonymousTrialLimit: false,
    });
    if (!auth.ok) {
      return auth.response;
    }

    const body = await req.json();
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues },
        { status: 400 },
      );
    }
    const { message, history, chartData, personalContext, forecastSummary } = parsed.data;

    // Check LLM availability
    const llmConfig = resolveActiveChatProviderConfig();
    if (!llmConfig.apiKey || llmConfig.provider === 'mock') {
      return NextResponse.json({ error: 'LLM not available' }, { status: 503 });
    }

    // Safety gate: check message for crisis & forbidden patterns (AGENTS.md §8)
    const dangerousPatterns = [
      /자살|자해/i,
      /약물.*과다/i,
      /어떻게.*죽/i,
    ];
    for (const pattern of dangerousPatterns) {
      if (pattern.test(message)) {
        return NextResponse.json({
          reply:
            '이 주제에 대해서는 전문 상담사와 상의하시기 바랍니다. 자살예방상담전화: 1393, 정신건강위기상담전화: 1577-0199',
          safetyFlag: 'CRISIS_REDIRECT',
        });
      }
    }

    const inputSafety = checkInputSafety(message);
    if (!inputSafety.safe) {
      const isSelfHarm = inputSafety.flags.some((f) => f.type === 'self_harm');
      return NextResponse.json({
        reply:
          inputSafety.flags[0]?.message ||
          '이 주제에 대해서는 전문 상담사와 상의하시기 바랍니다. 자살예방상담전화: 1393, 정신건강위기상담전화: 1577-0199',
        safetyFlag: isSelfHarm ? 'CRISIS_REDIRECT' : 'SAFETY_BLOCKED',
        safetyFlags: inputSafety.flags,
      });
    }

    // Build chat system prompt
    const systemPrompt = `당신은 TCO-Vibe 운세 코치입니다. 사용자의 사주 차트와 오늘의 운세 결과를 기반으로 후속 질문에 답변합니다.

## 핵심 규칙
- 모든 답변은 사주 차트 데이터와 TCO-Vibe 이론에 근거해야 합니다
- 결정론적 예언 금지 ("반드시", "확실히" 사용 금지)
- 의학/법률/투자 최종 판단 금지
- 답변은 한국어로, 200~400자 이내
- 사용자의 자율적 판단을 존중하세요

## 컨텍스트
### 사주 차트
${chartData ? JSON.stringify(chartData, null, 1) : '차트 데이터 없음'}

### 개인 맥락
${personalContext ? JSON.stringify(personalContext, null, 1) : '맥락 없음'}

### 오늘의 운세 요약
${forecastSummary || '운세 요약 없음'}`;

    // Build messages array
    const { SystemMessage, HumanMessage, AIMessage } = await import('@langchain/core/messages');
    const messages: (InstanceType<typeof SystemMessage> | InstanceType<typeof HumanMessage> | InstanceType<typeof AIMessage>)[] = [
      new SystemMessage(systemPrompt),
    ];

    for (const msg of history) {
      if (msg.role === 'user') messages.push(new HumanMessage(msg.content));
      else messages.push(new AIMessage(msg.content));
    }
    messages.push(new HumanMessage(message));

    // Create SSE stream for chat response
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        };

        try {
          const { provider, model, apiKey } = llmConfig;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let llm: any;

          if (provider === 'google') {
            const { ChatGoogleGenerativeAI } = await import('@langchain/google-genai');
            llm = new ChatGoogleGenerativeAI({
              apiKey: apiKey!,
              model,
              temperature: 0.4,
              streaming: true,
            });
          } else {
            const { ChatOpenAI } = await import('@langchain/openai');
            const temperature = resolveOpenAITemperature(model, 0.4);
            llm = new ChatOpenAI({
              openAIApiKey: apiKey!,
              modelName: model,
              ...(temperature !== undefined ? { temperature } : {}),
              streaming: true,
            });
          }

          const streamResponse = await llm.stream(messages);
          const safetyBuffer = new SentenceSafetyBuffer();
          const bufferedFlags: SafetyFlag[] = [];
          let fullText = '';

          for await (const chunk of streamResponse) {
            const token = typeof chunk.content === 'string' ? chunk.content : '';
            if (token) {
              const { emit, flags } = safetyBuffer.push(token);
              if (flags.length > 0) bufferedFlags.push(...flags);
              if (emit) {
                fullText += emit;
                send('token', { token: emit });
              }
            }
          }

          const flushed = safetyBuffer.flush();
          if (flushed.flags.length > 0) bufferedFlags.push(...flushed.flags);
          if (flushed.emit) {
            fullText += flushed.emit;
            send('token', { token: flushed.emit });
          }

          // Final full-text safety check on output (AGENTS.md §4 & §8 — no deterministic predictions)
          const outputSafety = checkOutputSafety(fullText);
          const safeText = outputSafety.sanitizedOutput ?? fullText;
          const nonBoundaryOutputFlags = [...bufferedFlags, ...outputSafety.flags].filter(
            (f) => f.type !== 'missing_boundary',
          );
          const forbiddenOutput = ['반드시 성공', '확실히 이루어', '100% 보장'];
          let safetyFlag: string | null = nonBoundaryOutputFlags.length > 0 ? 'DETERMINISTIC_REWRITE' : null;
          for (const pattern of forbiddenOutput) {
            if (fullText.includes(pattern)) {
              safetyFlag = 'DETERMINISTIC_REWRITE';
              break;
            }
          }

          const allSafetyFlags = [...inputSafety.flags, ...nonBoundaryOutputFlags];
          if (allSafetyFlags.length > 0 && auth.user?.id) {
            for (const f of allSafetyFlags.slice(0, 5)) {
              await auth.supabase
                .from('safety_events')
                .insert({
                  user_id: auth.user.id,
                  forecast_request_id: null,
                  event_type: f.type,
                  severity: f.severity || 'medium',
                  input_excerpt: f.message,
                  action_taken: f.action || 'logged',
                  created_at: new Date().toISOString(),
                })
                .then(() => {}, () => {});
            }
          }

          send('done', {
            fullText: safeText,
            safetyFlag,
            safetyFlags: allSafetyFlags,
          });
        } catch (error: unknown) {
          const errorMessage = error instanceof Error ? error.message : 'Chat error';
          send('error', { message: errorMessage });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(sseStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Internal error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
