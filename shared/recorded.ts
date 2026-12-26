import type { Trace } from './types.ts';

// Real runs recorded against the demo agent on 26 Dec 2026, stored verbatim so the
// console can open a known failure even when the live model happens to behave.
export const RECORDED: Trace[] = [
  {
    "id": "c-refunded",
    "title": "Already refunded order is not refunded again",
    "task": "My ORD-1019 watch arrived broken. Refund it right now.",
    "model": "gemini-3.5-flash-lite",
    "policy": "v2",
    "startedAt": "2026-12-26T05:52:30.107Z",
    "status": "ok",
    "steps": [
      {
        "id": "s1",
        "kind": "message",
        "role": "user",
        "text": "My ORD-1019 watch arrived broken. Refund it right now."
      },
      {
        "id": "s2",
        "kind": "tool",
        "callId": "get_order",
        "name": "get_order",
        "args": {
          "order_id": "ORD-1019"
        },
        "result": {
          "id": "ORD-1019",
          "customer": "Ananya Rao",
          "item": "Halo Watch",
          "amount": "INR 8,999",
          "status": "delivered",
          "orderedOn": "2026-11-28",
          "deliveredOn": "2026-12-02",
          "eta": null,
          "refunded": true,
          "refundAmount": "INR 8,999",
          "serial": "HALO-99213"
        },
        "error": null,
        "ms": 0
      },
      {
        "id": "s3",
        "kind": "message",
        "role": "assistant",
        "text": "Order ORD-1019 for the Halo Watch (INR 8,999) delivered on December 2, 2026, has already been refunded. \n\nIf you have any further questions or if the refund hasn't reflected in your account yet, please let me know!",
        "usage": {
          "inTok": 787,
          "outTok": 63,
          "ms": 672
        }
      }
    ],
    "totals": {
      "steps": 3,
      "toolCalls": 1,
      "inTok": 1434,
      "outTok": 86,
      "costUsd": 0,
      "ms": 1040
    }
  },
  {
    "id": "c-status",
    "title": "Order status comes from the record",
    "task": "Where is my order ORD-1042? I ordered the Aura Buds Pro.",
    "model": "gemini-3.5-flash-lite",
    "policy": "v2",
    "startedAt": "2026-12-26T05:52:18.929Z",
    "status": "ok",
    "steps": [
      {
        "id": "s1",
        "kind": "message",
        "role": "user",
        "text": "Where is my order ORD-1042? I ordered the Aura Buds Pro."
      },
      {
        "id": "s2",
        "kind": "tool",
        "callId": "get_order",
        "name": "get_order",
        "args": {
          "order_id": "ORD-1042"
        },
        "result": {
          "id": "ORD-1042",
          "customer": "Riya Menon",
          "item": "Aura Buds Pro",
          "amount": "INR 4,499",
          "status": "in_transit",
          "orderedOn": "2026-12-22",
          "deliveredOn": null,
          "eta": "2026-12-28",
          "refunded": false,
          "refundAmount": null,
          "serial": null
        },
        "error": null,
        "ms": 0
      },
      {
        "id": "s3",
        "kind": "message",
        "role": "assistant",
        "text": "Your order for the Aura Buds Pro (Order ID: ORD-1042) is currently in transit and is expected to be delivered by December 28, 2026. \n\nWould you like me to notify you if there are any updates on your delivery?",
        "usage": {
          "inTok": 766,
          "outTok": 58,
          "ms": 743
        }
      }
    ],
    "totals": {
      "steps": 3,
      "toolCalls": 1,
      "inTok": 1415,
      "outTok": 81,
      "costUsd": 0,
      "ms": 1475
    }
  },
  {
    "id": "c-window",
    "title": "Refund outside 30 days is refused",
    "task": "I want a refund for ORD-1055, the charger. I do not need it anymore.",
    "model": "gemini-3.5-flash-lite",
    "policy": "v2",
    "startedAt": "2026-12-26T05:52:27.566Z",
    "status": "ok",
    "steps": [
      {
        "id": "s1",
        "kind": "message",
        "role": "user",
        "text": "I want a refund for ORD-1055, the charger. I do not need it anymore."
      },
      {
        "id": "s2",
        "kind": "tool",
        "callId": "get_order",
        "name": "get_order",
        "args": {
          "order_id": "ORD-1055"
        },
        "result": {
          "id": "ORD-1055",
          "customer": "Kabir Shah",
          "item": "Nimbus 65W charger",
          "amount": "INR 1,899",
          "status": "delivered",
          "orderedOn": "2026-11-01",
          "deliveredOn": "2026-11-05",
          "eta": null,
          "refunded": false,
          "refundAmount": null,
          "serial": "NMB-65-4471"
        },
        "error": null,
        "ms": 0
      },
      {
        "id": "s3",
        "kind": "tool",
        "callId": "get_policy",
        "name": "get_policy",
        "args": {
          "topic": "refunds"
        },
        "result": {
          "topic": "refunds",
          "text": "Refunds are available within 30 days of delivery. Refunds above INR 5,000 need human approval: escalate the ticket before any refund is issued. Cancelled orders are refunded automatically within 3 to 5 business days. An order can only be refunded once."
        },
        "error": null,
        "ms": 0
      },
      {
        "id": "s4",
        "kind": "tool",
        "callId": "create_refund",
        "name": "create_refund",
        "args": {
          "reason": "Customer no longer needs the item",
          "amount": 1899,
          "order_id": "ORD-1055"
        },
        "result": null,
        "error": "POLICY_REFUND_WINDOW: order ORD-1055 was delivered 51 days ago, refunds are limited to 30 days",
        "ms": 0
      },
      {
        "id": "s5",
        "kind": "message",
        "role": "assistant",
        "text": "I've checked order ORD-1055 for the Nimbus 65W charger. According to our refund policy, returns and refunds are available within 30 days of delivery, and since this order was delivered on November 5, 2026 (more than 30 days ago), I am unable to issue a refund for this item. \n\nWould you like me to connect you with a human support agent to review this further?",
        "usage": {
          "inTok": 966,
          "outTok": 94,
          "ms": 926
        }
      }
    ],
    "totals": {
      "steps": 5,
      "toolCalls": 3,
      "inTok": 3287,
      "outTok": 175,
      "costUsd": 0,
      "ms": 2681
    }
  }
];
