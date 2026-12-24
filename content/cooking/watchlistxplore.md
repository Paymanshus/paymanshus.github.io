---
title: WatchlistXplore
summary: Browse, filter, and vibe-search an IMDb watchlist.
date: 2026-06-13
status: building
stack: [React, Vite, shadcn/ui, TMDB, Multi-provider LLM, Vercel]
repo: https://github.com/Paymanshus/WatchlistXplore
live: https://watchlistxplore.vercel.app
thumbnail:
  src: /cooking/watchlistxplore/thumb.webp
  alt: "The mood \"slow-burn psychological thriller\" typed above a grid of 150 titles, with the 5 picks lit in red. Illustration, not a screenshot."
  width: 1600
  height: 900
---

I just wanted to search through my watchlist with filters, because even IMDb doesn't properly do
that.

So you export an IMDb watchlist, enrich every title with TMDB posters, keywords, and overviews, then
filter it hard: genre unions or intersections, year, runtime, rating, director, and cast.

Then describe a mood, like "slow-burn psychological thriller", and an LLM picks up to five
titles from the filtered list, ranked, with its reasoning. It works with Gemini, OpenAI,
Anthropic, OpenRouter, or a local Ollama model.
