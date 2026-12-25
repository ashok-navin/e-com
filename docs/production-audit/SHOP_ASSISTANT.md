# Shopping assistant (AI chatbot)

A consultative chat guide on the storefront ("Dr Beppy's Care Guide"). It helps shoppers choose
products and shows real product cards with **Add to cart**. It answers in the shopper's own style:
Tamil script, Tanglish (Tamil in English letters) or English.

## Switching it on
| Variable | Value |
| --- | --- |
| `OPENAI_API_KEY` | the client's OpenAI key (the assistant stays hidden without it) |
| `OPENAI_CHAT_MODEL` | optional, default `gpt-4.1-mini` |
| `ASSISTANT_ENABLED` | `false` hides it without removing the key |

After setting them on Vercel, **redeploy** so every page picks them up.

## What it will and won't do
- Recommends only published catalogue products; prices, MRP, offers and stock come from the store.
- No health or cure claims; medical concerns are pointed to a doctor.
- Can't see orders or payments; points shoppers to My Account or the store's contact details.
- Never asks for card details, UPI PIN, OTP or passwords.
- Hidden on `/admin` and `/checkout`.

## Privacy and limits
- Conversations are not stored on the server and message text is never logged. The chat lives in the
  shopper's browser tab only (sessionStorage).
- Messages are sent to OpenAI to generate replies. **The privacy policy should mention this**
  (client to approve the wording).
- Rate limits per visitor: 12 messages a minute, 150 a day. Replies are capped at about 600 tokens.

## Code
`src/lib/assistant/` (language detection, prompt and catalogue grounding, OpenAI call),
`src/app/api/assistant/chat/route.ts` (streaming API), `src/components/assistant/ShopAssistant.tsx`.
Tests: `src/__tests__/shop-assistant.test.ts`.
