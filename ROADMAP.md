# Roadmap

| Stage | Implementation order | Acceptance |
| --- | --- | --- |
| 1 | Battlefield, camera, procedural models and selection | Move 100 units in a browser |
| 2 | Routes, formations, projectile and melee combat | Resolve combat with 500 units |
| 3 | Economy, construction, production and defenses | Gather, build and train through the player interface |
| 4 | Autonomous opponent | Simulate from normal starting economy through a keep victory |
| 5 | Chunked rendering, visibility and performance | Measure 500, 2,000 and 5,000 active units |
| 6 | Menus, persistence, audio and polish | Browser smoke, load round-trip and keyboard verification |

Browser and simulation results are recorded below as implementation is verified.

## Stage 1 · Battlefield and orders

Edge selected and moved all 100 units in the battlefield scenario. The bridge scenario routed all 100 units to the far bank. An earlier bridge run stranded two units after local separation pushed them off their cached route. Blocked steps now invalidate the route and retry before ending the order.

## Stage 2 · Combat

The 500-unit browser scenario resolved 487 deaths, left 13 survivors and reached 99 simultaneous projectiles. The mouse and keyboard check placed all 14 selected troops into move and hold states and saved a control group.

## Stage 3 · Economy and defenses

The economy scenario gathered resources while completing one house, three contiguous wall segments and one gate. Population capacity rose from 60 to 78, a queued villager finished and the gate cell was traversable for its owner only. A browser pointer check placed a house, and the training tab queued a villager from the starting Town Hall.

## Stage 4 · End-to-end skirmishes

Three autonomous opponents on different combinations of seed, difficulty and personality defeated a passive Crown in 3:17, 4:34 and 6:25 of simulation time. Veteran/Balanced built 17 structures, trained 89 units and secured eight strategic sites before destroying the Crown Town Hall. In the player-side scenario, the Crown started with the normal opening, built towers and workshops, trained a siege force, and destroyed the Recruit/Defensive Town Hall in 6:20. The browser displayed the victory dialog.

The 30–60 minute human-session target remains open. These automated scenarios ran from opening economy to victory but were much shorter than that target.

## Stage 5 · Performance

Edge at 1440 × 900 on an NVIDIA GeForce RTX 5070 Laptop GPU, ANGLE/D3D11. Each movement run measured 600 browser frames, excluding warmup. Frustum culling and automatic LOD were enabled. The data represents this hardware and these short runs.

| Active units | Mean FPS | P95 frame time |
| --- | ---: | ---: |
| 500 | 165 | 6.2 ms |
| 2,000 | 165 | 6.2 ms |
| 5,000 | 162.8 | 6.3 ms |

The 5,000-unit combat sample began at 5,000 and fell to 4,463 during its 300 frames. The mean was 165 FPS and P95 was 6.2 ms. In a separate 400-step CPU-only navigation and simulation run, the 5,000-unit scenario took 2.41 ms per step on average with a 3.7 ms P95. Units began to exchange fire after reaching their movement destinations during this run. The maximum skirmish setting supports 2,500 per faction.

## Stage 6 · Menu, persistence and polish

The browser interaction check toggled audio, changed the map seed, started a new skirmish and loaded the previous game. The loaded game restored the seed, training queue and control group. Serialization checks also matched units, resources, simulation tick, buildings and projectiles. The Edge console reported zero errors and warnings during acceptance. All JavaScript files passed Node syntax checks, and Three.js is the sole production dependency.
