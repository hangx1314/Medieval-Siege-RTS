# Medieval Siege RTS

The 512 × 512 world uses centered x/z coordinates. A seed defines the relief, river, bridge crossings, resource patches and landmarks. Game state lives in plain JavaScript, independent of Three.js and the DOM.

| Module | Responsibility |
| --- | --- |
| map | Seeded height, river, resource patches and terrain coordinates |
| navigation | Occupancy grid, faction-sensitive gates, A* and shared flow fields |
| units | Pooled structure-of-arrays storage, spatial indexing and formation slots |
| world | Fixed 20 Hz tick, orders, combat, economy, construction and victory |
| ai | Utility strategy scores and army state transitions through the public world commands |
| models and renderer | Procedural geometry, terrain chunks, animation, shadows and visibility |
| main and interface | Session loop, camera, inputs, HUD, minimap and menu |
| audio | Web Audio synthesis from simulation events |

Unit handles combine a slot and generation so reused indices cannot inherit stale orders or control groups. Buildings have monotonic IDs. A new match initializes both factions through the same rules. Construction commits resource costs once, production reserves population when queued, and visibility remains separate from terrain occupancy.

A* serves small orders and obstacle rerouting. Shared reverse distance fields serve large orders. Movement and combat query local spatial cells. Instanced units are grouped into visibility chunks and rendered with a reduced rig at distant zoom. The scene reads completed simulation state and never changes it. Fixed-size projectile and unit pools bound hot-loop memory.

Save data includes seed, simulation time, resources, entity state, pending queues, AI state and fog exploration. Navigation, spatial indexes and meshes are rebuilt on load. Browser storage is local to the origin.

Construction uses a validated list of footprints so a wall order commits all segments together. Owned gates are omitted from their owner's occupancy layer. Resource workers have an assigned patch, camp buildings improve collection near the corresponding patches and military presence secures strategic income. The house and the population ceiling both constrain production.

Commander strategy weighs development, expansion, defense and assault. Army state drives mustering, territorial expeditions, defensive interception, siege, cavalry flanking and regrouping. Enemy reconnaissance uses the same visibility grid rendered for the Crown, and all spending and construction go through the same World methods.

The optional browser verification module starts separate seeded scenarios through the same world and renderer. The normal skirmish never imports it.
