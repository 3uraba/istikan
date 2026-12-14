// Generates /phrase-ids.json at build time: every phrase id, so the Worker accepts answer reports only for real phrases.
import { allPhrases } from '../lib/content';

export function GET() {
  return new Response(JSON.stringify(allPhrases.map((p) => p.id).sort()), { headers: { 'content-type': 'application/json' } });
}
