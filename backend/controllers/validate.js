app.get("/api/validate-token", authMiddleware, (req, res) => {
  res.status(200).json({ success: true });
});
