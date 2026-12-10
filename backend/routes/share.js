const express = require("express");
const crypto = require("crypto");
const SharedLink = require("../models/SharedLink");
const Transaction = require("../models/Transaction");
const Friend = require("../models/Friend");
const User = require("../models/User");
const auth = require("../middleware/auth");
const { isFutureDate } = require("../utils/validateDate");

const router = express.Router();

// POST /api/share/generate — Generate a shareable link
router.post("/generate", auth, async (req, res) => {
  try {
    const { friendId, startDate, endDate } = req.body;

    // Validate friend belongs to user
    const friend = await Friend.findOne({ _id: friendId, userId: req.user.id });
    if (!friend) {
      return res.status(404).json({ message: "Friend not found" });
    }

    if (!startDate || !endDate) {
      return res.status(400).json({ message: "Start date and end date are required" });
    }

    const startCheck = isFutureDate(startDate);
    const endCheck = isFutureDate(endDate);
    if (!startCheck.valid || !endCheck.valid) {
      return res.status(400).json({ message: startCheck.error || endCheck.error });
    }
    if (startCheck.parsed > endCheck.parsed) {
      return res.status(400).json({ message: "From date cannot be after To date" });
    }

    // Generate a secure random token
    const token = crypto.randomBytes(32).toString("hex");

    const sharedLink = await SharedLink.create({
      token,
      userId: req.user.id,
      friendId,
      startDate,
      endDate,
    });

    res.status(201).json({ token: sharedLink.token });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// GET /api/share/:token — Get shared statement data (PUBLIC ROUTE)
router.get("/:token", async (req, res) => {
  try {
    const sharedLink = await SharedLink.findOne({ token: req.params.token });
    if (!sharedLink) {
      return res.status(404).json({ message: "Invalid or expired link" });
    }

    const friend = await Friend.findById(sharedLink.friendId);
    const user = await User.findById(sharedLink.userId);

    if (!friend || !user) {
      return res.status(404).json({ message: "Data not found" });
    }

    // Adjust endDate to include the entire day
    const adjustedEndDate = new Date(sharedLink.endDate);
    adjustedEndDate.setHours(23, 59, 59, 999);

    const transactions = await Transaction.find({
      userId: user._id,
      friendId: friend._id,
      date: { $gte: sharedLink.startDate, $lte: adjustedEndDate },
    }).sort({ date: -1 });

    // Calculate summary for the specific date range
    let totalGiven = 0;
    let totalReceived = 0;

    transactions.forEach((t) => {
      if (t.type === "given") totalGiven += t.amount;
      else totalReceived += t.amount;
    });

    res.json({
      ownerName: user.name,
      friend: {
        _id: friend._id,
        name: friend.name,
      },
      dateRange: {
        startDate: sharedLink.startDate,
        endDate: sharedLink.endDate,
      },
      transactions,
      summary: {
        totalGiven,
        totalReceived,
        netBalance: totalGiven - totalReceived,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

module.exports = router;
