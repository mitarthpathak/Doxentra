import express from 'express';
import { deleteGraph, getDocument, listGraphs, updateDocument } from '../lib/db.js';
import { requireOwner } from '../lib/owner.js';

const router = express.Router();

// Saved graphs of the account or guest workspace.
router.get('/graphs', requireOwner, async (req, res) => {
  const graphs = await listGraphs(req.owner);
  res.json({
    success: true,
    graphs: graphs.map(g => ({
      _id: String(g._id),
      filename: g.filename,
      createdAt: g.createdAt,
      metadata: g.metadata,
      graph: g.graph,
      fallbackUsed: g.graphFallback ?? g.source === 'fallback',
    })),
  });
});

router.delete('/graphs/:id', requireOwner, async (req, res) => {
  // A concept map built from an extracted document: remove only the map.
  const doc = await getDocument(req.params.id, req.owner);
  if (doc) {
    await updateDocument(doc._id, req.owner, { graph: null, graphFallback: null });
    return res.json({ success: true });
  }
  const ok = await deleteGraph(req.params.id, req.owner);
  if (!ok) return res.status(404).json({ success: false, error: 'Graph not found.' });
  res.json({ success: true });
});

export default router;
