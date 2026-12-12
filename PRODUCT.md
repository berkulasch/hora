# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

iOS first, phone only (`supportsTablet: false`). Android ships from the same Expo codebase and follows the iOS design rather than adapting to Material conventions.

## Users

Watch owners, from someone with one watch to a collector with fifty. Both ends matter equally: a single-watch owner has to feel at home, and a large collection has to stay easy to manage.

Their jobs:
- Photograph a watch they own, have it identified, and put it on their shelf.
- Keep ownership records: purchase date, price, condition, warranty, box and papers.
- Follow how the estimated value of their collection changes over time.
- Keep a wishlist with priorities and target prices.
- Browse other collectors' shelves, follow them, like, comment and review watches, and talk in Rooms.

## Product Purpose

Hora is a collector's shelf, not a catalog. It gives owners one place for their collection and its records, and a community where every watch you see is on someone's real wrist rather than in a marketing photo. Success is collectors keeping their real collection here and coming back to the community to discover references.

## Positioning

Every watch in Hora belongs to someone who photographed it. The product is built on the owner's own photos, so a catalog or marketplace app can't claim the same.

## Operating Context

- Used on a phone, often right after taking a wrist shot or box shot.
- The camera identifies the watch (brand, model, reference) from the photo.
- Social parts: user profiles and shelves, follows, likes, comments, reviews, Rooms (public, or private with an invite code), notifications.
- Safety tools: report and block, plus a blocked-users list.

## Capabilities and Constraints

- **No photo, no shelf.** A watch only goes on a shelf with the owner's own photo.
- **Private by default.** The user decides what to share. No ads, no tracking.
- **Languages:** the app UI must ship in English (default), Turkish, Spanish and German. Layouts must fit the longer Turkish and German strings. As of 2026-12-11 the UI is hardcoded English with no localization layer.
- **Dark-only UI** (`userInterfaceStyle: dark`), built around watch photography.
- Stack: Expo / React Native with expo-router, and Supabase for the backend.
- Undecided: a future **Hora Pro** subscription (in-app purchase) is planned but its contents are not defined.

## Brand Commitments

- Name: **Hora** (App Store name "Hora: Watch Collection"). The repo and bundle ID still use "wristshelf".
- Voice from the store listing: direct and short, for enthusiasts ("No photo, no shelf. That's the whole rule.").
- Icon concepts live in `design/icon-concepts/`.

## Evidence on Hand

- Store copy in English and Turkish: `store/app-store-listing.md`.
- Legal and support pages: `legal-site/` (privacy, terms, support).
- No testimonials, user counts, press or valuation data sources are recorded. Don't invent them.

## Product Principles

1. The owner's photo is the source of truth. Design around real wrist shots, not stock images.
2. Collection first, community second. Managing your own shelf must never feel like a social feed.
3. Privacy is the default. Sharing is always a clear choice the user makes.
4. One watch or fifty, it should feel equally good.
