const express = require("express");
const Friend = require("../models/Friend");
const Transaction = require("../models/Transaction");
const auth = require("../middleware/auth");
const { isFutureDate } = require("../utils/validateDate");

const router = express.Router();

router.use(auth);

/**
 * Resolves AI provider configuration from environment variables.
 * Supports Groq (GROQ_API_KEY / gsk_*) and xAI Grok (GROK_API_KEY / XAI_API_KEY / xai-*).
 */
function getAiProviderConfig() {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const grokKey = (process.env.GROK_API_KEY || process.env.XAI_API_KEY)?.trim();

  if (groqKey) {
    const isXai = groqKey.startsWith("xai-");
    return {
      apiKey: groqKey,
      url: isXai
        ? "https://api.x.ai/v1/chat/completions"
        : "https://api.groq.com/openai/v1/chat/completions",
      model: process.env.AI_MODEL || (isXai ? "grok-2-latest" : "openai/gpt-oss-120b"),
      provider: isXai ? "xAI Grok" : "Groq",
    };
  }

  if (grokKey) {
    const isGroq = grokKey.startsWith("gsk_");
    return {
      apiKey: grokKey,
      url: isGroq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://api.x.ai/v1/chat/completions",
      model: process.env.AI_MODEL || (isGroq ? "openai/gpt-oss-120b" : "grok-2-latest"),
      provider: isGroq ? "Groq" : "xAI Grok",
    };
  }

  return null;
}

/**
 * Matches an extracted friendId or friendName against the user's existing friends.
 */
function resolveFriend(friends, parsedFriendId, parsedFriendName) {
  if (parsedFriendId) {
    const byId = friends.find((f) => f._id.toString() === String(parsedFriendId));
    if (byId) return { friend: byId };
  }

  if (!parsedFriendName || !String(parsedFriendName).trim()) {
    return { friend: null };
  }

  const target = String(parsedFriendName).trim().toLowerCase();

  // 1. Exact case-insensitive match
  const exact = friends.find((f) => f.name.trim().toLowerCase() === target);
  if (exact) return { friend: exact };

  // 2. Prefix or token match (e.g., "Tejas" -> "Tejas Jaulkar")
  const partialMatches = friends.filter((f) => {
    const lower = f.name.trim().toLowerCase();
    const parts = lower.split(/\s+/);
    return parts.some((p) => p === target) || lower.startsWith(target);
  });

  if (partialMatches.length === 1) {
    return { friend: partialMatches[0] };
  }
  if (partialMatches.length > 1) {
    return {
      ambiguous: partialMatches.map((f) => f.name),
    };
  }

  return { friend: null, extractedName: String(parsedFriendName).trim() };
}

function getLocalTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// POST /api/ai/transaction — Parse natural language and create a friend transaction
router.post("/transaction", async (req, res) => {
  try {
    const config = getAiProviderConfig();
    if (!config) {
      return res.status(503).json({
        message: "AI service is not configured. Add GROQ_API_KEY or GROK_API_KEY to backend/.env",
      });
    }

    const { prompt, contextFriendId, createFriendIfMissing } = req.body;
    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ message: "Please enter a transaction prompt" });
    }

    const friends = await Friend.find({ userId: req.user.id }).sort({ name: 1 });
    const contextFriend = contextFriendId
      ? friends.find((f) => f._id.toString() === String(contextFriendId))
      : null;

    const todayStr = getLocalTodayStr();
    const friendsListJson = JSON.stringify(
      friends.map((f) => ({ id: f._id.toString(), name: f.name }))
    );

    const systemPrompt = [
      "You are a financial transaction parser for the FriendSplit app.",
      `Today's date is ${todayStr} (YYYY-MM-DD).`,
      `The user's existing friends are: ${friendsListJson}.`,
      contextFriend
        ? `The user is currently viewing friend: "${contextFriend.name}" (id: "${contextFriend._id.toString()}"). If the user uses a pronoun (he/she/him/her/them) or omits the friend name, assume this friend.`
        : "",
      "Extract a single personal friend transaction from the user's message and reply ONLY with a valid JSON object matching this schema:",
      "{",
      '  "understood": boolean,',
      '  "friendId": string | null,',
      '  "friendName": string | null,',
      '  "amount": number | null,',
      '  "type": "given" | "received" | null,',
      '  "date": "YYYY-MM-DD" | null,',
      '  "note": string,',
      '  "reason": string | null',
      "}",
      "Rules:",
      '- "given" means the user gave/lent/paid money to the friend (e.g. "I gave Tejas ₹20", "paid for Rahul", "lent 100 to Priya").',
      '- "received" means the user got/received/borrowed money from the friend (e.g. "Tejas gave me 50", "received ₹200 from Aditya", "got 30 back").',
      '- Convert dates like "20/09/2026" (DD/MM/YYYY), "20 Sep 2026", "yesterday", "today" into "YYYY-MM-DD". If no date is mentioned, use today\'s date.',
      "- Match friendId from the existing friends list whenever a name matches (even first name only). If it is a new friend name not in the list, set friendId to null and friendName to the extracted name.",
      '- Put any extra context (like "lunch", "cab", "dinner", "movie") into "note", or "" if none.',
      '- If amount <= 0 or missing, or intent is unclear, set "understood": false and explain briefly in "reason".',
    ]
      .filter(Boolean)
      .join("\n");

    const aiResponse = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: String(prompt).trim() },
        ],
      }),
    });

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      return res.status(502).json({
        message: `AI provider (${config.provider}) error: ${aiResponse.status}`,
        detail: errText.slice(0, 200),
      });
    }

    const aiData = await aiResponse.json();
    const rawContent = aiData?.choices?.[0]?.message?.content;
    if (!rawContent) {
      return res.status(502).json({ message: "Empty response from AI provider" });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      return res.status(502).json({ message: "AI returned invalid JSON" });
    }

    if (!parsed.understood) {
      return res.status(400).json({
        message: parsed.reason || "Could not understand transaction details. Try including friend name, amount, and whether you gave or received.",
      });
    }

    const numAmount = Number(parsed.amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ message: "Please specify a valid amount greater than 0" });
    }

    if (!["given", "received"].includes(parsed.type)) {
      return res.status(400).json({ message: "Could not determine whether you gave or received money" });
    }

    const txDate = parsed.date || todayStr;
    const dateCheck = isFutureDate(txDate);
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.error });
    }

    let resolution = resolveFriend(
      friends,
      parsed.friendId || (contextFriend && !parsed.friendName ? contextFriend._id : null),
      parsed.friendName
    );

    if (resolution.ambiguous) {
      return res.status(400).json({
        message: `Multiple friends match "${parsed.friendName}": ${resolution.ambiguous.join(", ")}. Please use their full name.`,
      });
    }

    let targetFriend = resolution.friend;
    let createdFriend = false;

    if (!targetFriend) {
      const missingName = resolution.extractedName || parsed.friendName;
      if (!missingName) {
        return res.status(400).json({ message: "Could not identify which friend this transaction is for" });
      }

      if (!createFriendIfMissing) {
        return res.status(200).json({
          needsFriendCreation: true,
          parsed: {
            friendName: missingName,
            amount: Math.round(numAmount * 100) / 100,
            type: parsed.type,
            date: txDate,
            note: parsed.note || "",
          },
        });
      }

      targetFriend = await Friend.create({
        userId: req.user.id,
        name: missingName,
      });
      createdFriend = true;
    }

    const transaction = await Transaction.create({
      userId: req.user.id,
      friendId: targetFriend._id,
      amount: Math.round(numAmount * 100) / 100,
      type: parsed.type,
      date: txDate,
      note: parsed.note ? String(parsed.note).trim() : "",
    });

    res.status(201).json({
      transaction,
      friend: {
        _id: targetFriend._id,
        name: targetFriend.name,
      },
      createdFriend,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

module.exports = router;
