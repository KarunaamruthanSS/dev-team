---
name: perplexity-research
description: Research a question on the live web with Perplexity (search, cited answers and deep multi-source research), cross-check the key claims, and write up findings with dated sources. Use for market, competitor, user and technology research, or whenever current facts with citations are needed.
---

# Research with Perplexity

Perplexity searches the live web and answers with citations. This plugin
connects it as an MCP server named `perplexity`. Its tools have names that end
in `perplexity_search`, `perplexity_ask`, `perplexity_research` and
`perplexity_reason` (the full name has a server prefix). Load them with
ToolSearch if they are deferred.

## Pick the right tool

| Tool | Use it for | Cost and speed |
| --- | --- | --- |
| `perplexity_search` | Finding sources and links for a narrow fact | Fast, cheap |
| `perplexity_ask` | A short answer with citations to a clear question | Fast |
| `perplexity_research` | The 1–3 core questions that need a deep, multi-source report | Slow (minutes), costs more |
| `perplexity_reason` | Weighing options and trade-offs once you have the facts | Medium |

## Method
1. **Split the question** into 3–7 sub-questions: users and their problem,
   competitors and alternatives, technical options, risks, numbers (market
   size, prices, adoption).
2. **Scan first.** Run `perplexity_search` or `perplexity_ask` on each
   sub-question. Note which ones need more depth.
3. **Go deep only where it matters.** Use `perplexity_research` for at most
   three central questions. Ask for sources and dates in the prompt.
4. **Cross-check.** For each claim the decision depends on, confirm it in a
   second, independent source (another Perplexity result, or WebSearch and
   WebFetch on the original page). If the sources disagree, report both.
5. **Date everything.** Keep the URL and the publication date of every
   source. Mark a claim as low confidence if it is older than 12 months or has
   only one source.
6. **Reason last.** Use `perplexity_reason` (or your own reasoning) to compare
   options once the facts are in.

## Write-up
- Lead with a 5-bullet summary.
- Put each claim next to its source number, e.g. "Most teams use X [3]".
- End with a numbered source list: title, URL, date.
- Separate facts from your interpretation.

## If Perplexity is not available
If no Perplexity tool is listed (the API key is not set, or the server failed
to start), say so in one line, then follow the same method with WebSearch and
WebFetch. Never claim a fact you did not find a source for.
