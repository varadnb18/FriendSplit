const express = require("express");
const Expense = require("../models/Expense");
const Group = require("../models/Group");
const auth = require("../middleware/auth");
const { isFutureDate } = require("../utils/validateDate");

const router = express.Router();

// All routes are protected
router.use(auth);

/**
 * Validates expense amount and builds normalized splits for equal or custom split types.
 */
function calculateAndValidateSplits(group, totalAmount, splitType, splits) {
  const numAmount = Number(totalAmount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return { error: "Amount must be greater than 0" };
  }

  const roundedTotal = Math.round(numAmount * 100) / 100;
  const memberIds = group.members.map((m) => m.toString());
  const memberIdSet = new Set(memberIds);

  if (splitType === "equal") {
    const totalPaise = Math.round(roundedTotal * 100);
    const basePaise = Math.floor(totalPaise / memberIds.length);
    const remainder = totalPaise % memberIds.length;

    const calculatedSplits = memberIds.map((memberId, index) => ({
      userId: memberId,
      amount: (basePaise + (index < remainder ? 1 : 0)) / 100,
    }));
    return { amount: roundedTotal, splits: calculatedSplits };
  }

  if (splitType === "custom") {
    if (!Array.isArray(splits) || splits.length === 0) {
      return { error: "Custom splits are required" };
    }

    const seenUsers = new Set();
    const calculatedSplits = [];
    let splitSum = 0;

    for (const s of splits) {
      const uid = s?.userId ? String(s.userId) : "";
      if (!uid || !memberIdSet.has(uid)) {
        return { error: "All split users must be members of the group" };
      }
      if (seenUsers.has(uid)) {
        return { error: "Duplicate user in custom splits" };
      }
      seenUsers.add(uid);

      const splitAmt = Number(s.amount);
      if (!Number.isFinite(splitAmt) || splitAmt < 0) {
        return { error: "Split amounts must be 0 or greater" };
      }

      const roundedSplit = Math.round(splitAmt * 100) / 100;
      splitSum += roundedSplit;
      if (roundedSplit > 0) {
        calculatedSplits.push({
          userId: uid,
          amount: roundedSplit,
        });
      }
    }

    if (Math.abs(splitSum - roundedTotal) > 0.01 || calculatedSplits.length === 0) {
      return {
        error: `Custom splits (₹${splitSum.toFixed(2)}) must add up to total amount (₹${roundedTotal.toFixed(2)})`,
      };
    }

    return { amount: roundedTotal, splits: calculatedSplits };
  }

  return { error: "Invalid split type" };
}

// POST /api/expenses — Add expense to group
router.post("/", async (req, res) => {
  try {
    const { groupId, amount, description, splitType, splits, paidBy, date } = req.body;

    if (!description || !String(description).trim()) {
      return res.status(400).json({ message: "Description is required" });
    }

    const dateCheck = isFutureDate(date);
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.error });
    }

    // Validate group
    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    // Check membership
    const isMember = group.members.some((m) => m.toString() === req.user.id);
    if (!isMember) {
      return res.status(403).json({ message: "You are not a member of this group" });
    }

    const payerId = paidBy ? String(paidBy) : req.user.id;
    if (!group.members.some((m) => m.toString() === payerId)) {
      return res.status(400).json({ message: "Payer must be a member of the group" });
    }

    const result = calculateAndValidateSplits(group, amount, splitType, splits);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }

    const expense = await Expense.create({
      groupId,
      paidBy: payerId,
      amount: result.amount,
      description: String(description).trim(),
      splitType,
      splits: result.splits,
      date: date || Date.now(),
    });

    const populatedExpense = await Expense.findById(expense._id)
      .populate("paidBy", "name email")
      .populate("splits.userId", "name email");

    res.status(201).json(populatedExpense);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// PUT /api/expenses/:id — Edit an expense
router.put("/:id", async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }

    const group = await Group.findById(expense.groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    const isMember = group.members.some((m) => m.toString() === req.user.id);
    if (!isMember) {
      return res.status(403).json({ message: "You are not a member of this group" });
    }

    const { amount, description, splitType, splits, paidBy, date } = req.body;

    if (!description || !String(description).trim()) {
      return res.status(400).json({ message: "Description is required" });
    }

    const dateCheck = isFutureDate(date);
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.error });
    }

    const payerId = paidBy ? String(paidBy) : expense.paidBy.toString();
    if (!group.members.some((m) => m.toString() === payerId)) {
      return res.status(400).json({ message: "Payer must be a member of the group" });
    }

    const result = calculateAndValidateSplits(group, amount, splitType, splits);
    if (result.error) {
      return res.status(400).json({ message: result.error });
    }

    expense.description = String(description).trim();
    expense.amount = result.amount;
    expense.splitType = splitType;
    expense.splits = result.splits;
    expense.paidBy = payerId;
    if (date) {
      expense.date = date;
    }

    await expense.save();

    const populatedExpense = await Expense.findById(expense._id)
      .populate("paidBy", "name email")
      .populate("splits.userId", "name email");

    res.json(populatedExpense);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// DELETE /api/expenses/:id — Delete an expense
router.delete("/:id", async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }

    const group = await Group.findById(expense.groupId);
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    const isMember = group.members.some((m) => m.toString() === req.user.id);
    if (!isMember) {
      return res.status(403).json({ message: "You are not a member of this group" });
    }

    await Expense.deleteOne({ _id: expense._id });
    res.json({ message: "Expense deleted" });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// GET /api/expenses/simplified/:groupId — Get simplified debts
router.get("/simplified/:groupId", async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId).populate("members", "name email");
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    // Check membership
    const isMember = group.members.some((m) => m._id.toString() === req.user.id);
    if (!isMember) {
      return res.status(403).json({ message: "You are not a member of this group" });
    }

    const expenses = await Expense.find({ groupId: req.params.groupId });

    // Calculate net balances for each member
    // Positive = they are owed money, Negative = they owe money
    const balances = {};
    group.members.forEach((m) => {
      balances[m._id.toString()] = { userId: m._id, name: m.name, email: m.email, amount: 0 };
    });

    expenses.forEach((expense) => {
      const payerId = expense.paidBy.toString();
      // The payer paid the full amount
      if (balances[payerId]) {
        balances[payerId].amount += expense.amount;
      }

      // Each person's split is what they owe
      expense.splits.forEach((split) => {
        const splitUserId = split.userId.toString();
        if (balances[splitUserId]) {
          balances[splitUserId].amount -= split.amount;
        }
      });
    });

    // Debt simplification algorithm
    const simplified = simplifyDebts(balances);

    res.json({
      group: {
        _id: group._id,
        name: group.name,
        members: group.members,
      },
      balances: Object.values(balances),
      simplifiedDebts: simplified,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

/**
 * Debt Simplification Algorithm
 * Minimizes the number of transactions needed to settle all debts
 *
 * Example:
 *   A owes B ₹100, B owes C ₹100
 *   Simplified: A pays C ₹100 directly
 */
function simplifyDebts(balances) {
  const people = Object.values(balances);
  const debts = [];

  // Separate into creditors and debtors
  const creditors = []; // positive balance = they are owed money
  const debtors = [];   // negative balance = they owe money

  people.forEach((p) => {
    if (p.amount > 0.01) {
      creditors.push({ ...p });
    } else if (p.amount < -0.01) {
      debtors.push({ ...p, amount: Math.abs(p.amount) });
    }
  });

  // Sort for greedy matching
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  let i = 0;
  let j = 0;

  while (i < creditors.length && j < debtors.length) {
    const settleAmount = Math.min(creditors[i].amount, debtors[j].amount);

    if (settleAmount > 0.01) {
      debts.push({
        from: { userId: debtors[j].userId, name: debtors[j].name },
        to: { userId: creditors[i].userId, name: creditors[i].name },
        amount: Math.round(settleAmount * 100) / 100,
      });
    }

    creditors[i].amount -= settleAmount;
    debtors[j].amount -= settleAmount;

    if (creditors[i].amount < 0.01) i++;
    if (debtors[j].amount < 0.01) j++;
  }

  return debts;
}

module.exports = router;
