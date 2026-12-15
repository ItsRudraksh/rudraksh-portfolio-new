---
trigger: always_on
---

# V3 World Continuity, Diegetic Inspection & Human Voice Contract

1. **Real Rigged Hand Only (Zero Greek Statues)**: `loader_hand_monolith.glb` MUST be the verified CC0 anatomical human hand (`hand-forearm.glb` or `anatomical-hand.glb`). NEVER load `marble_bust_01` or any Roman/Greek bust.
2. **Typography**: Use `Bricolage Grotesque` (display, optical size variable, sentence-case) + `Switzer` (body/UI) + `IBM Plex Mono` (metadata). Remove all `Cormorant Garamond` and `Space Grotesk` references.
3. **Human Copy Only**: Use the exact grounded copy from `docs/V3_COPY_AND_NARRATIVE_SCRIPT.md` and real career facts from `docs/PROJECTS_DATA.json`. Run `stop-slop` / `antislop-copywriting` / `humanizer` checks on every string in the UI.
4. **Spatial Continuity (Kill Plain Cross-Fades)**: Replace simple alpha dissolves between stages with physical camera-through-aperture handoffs + a 280ms chromatic/UV optical pulse at seams. Set `VirtualScroll.ts` sensitivity to `0.00020` so the journey feels deliberate and unhurried (~2.2x longer runway).
5. **No Generic Right-Side SaaS Drawer**: Delete/replace the right-side `Sheet` drawer (`ProjectDrawer.tsx`) with an **In-World Diegetic Inspection Mode**:
   - Clicking any Citadel pavilion smoothly flies the camera right into/above that pavilion's architectural alcove.
   - Display a **world-projected translucent architectural blueprint console** anchored to the 3D pavilion (`transform: translate3d(...)` + `@cult-ui/fluted-glass` aesthetic) alongside a live interactive 3D micro-toy on the pavilion itself.
   - Clicking the **Central Command Spire** flies the camera **inside the Citadel Foundry Hall** showing Rudraksh's real career timeline (Sarv Bio Labs, Waterr AI, Freelance, Chitkara CSE 8.86) and native systems (`ScreenStudio Windows`, `SlateClean`, `Canvas AI`).
6. **Playful Living Citadel**: Add interactive click/drag ocean ripples + harmonic plucks, bobbing boats, orbiting paper gliders, and a 4-mode **Sky/Time-of-Day Dial** (Dawn / Sunlit / Golden Hour / Twilight).
