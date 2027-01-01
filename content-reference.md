# Content reference: crpg

Generated from the registered schemas by `npm run content:build`. Do not edit it by hand.
How nodes are read is in [the data contract](https://github.com/rstevenson1237/display_engine/blob/main/docs/design/E1-E2-data-contract.md) section 5.2: one value is a property,
more than one value is a child node, and fields listed as arguments may be written as arguments in order.
Files use metres, seconds and degrees.

## Kinds

### `prefab`

Written `prefab "<id>"`.

A body of component nodes, plus `use "a" "b"`, `without "<component>"` and `child "<name>" { … }` (data contract 5.3).

### `level`

Written `level "<id>"`.

A body of settings blocks, `generate`, `spawn` and `on` rules (data contract 5.4 and 5.5).

### `language`

Written `language "<id>"`.

A body of `text "<id>" "<text>"` nodes. `{name}` in a text is filled by the caller (data contract 5.9).

### `game`

`game` has no id, and there is one. Without a `game` record every field takes its default.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `title` | text | "Untitled" | config | property |
| `start-level` | the id of a level or #null | #null | config | property |
| `tick-rate` | a whole number | 60 | config | property |
| `language` | text | "en" | config | property |
| `kits` | a list of text | (empty) | config | child node |
| `profile` | one of "smooth", "pixel" | "smooth" | config | property |
| `theme` | the id of a theme | "" | config | property |

### `theme`

Written `theme "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `background` | a colour written "#rrggbb" | "#0b0d14" | config | property |
| `panel` | a colour written "#rrggbb" | "#161a26" | config | property |
| `text` | a colour written "#rrggbb" | "#e8ecf4" | config | property |
| `muted` | a colour written "#rrggbb" | "#aab3c5" | config | property |
| `accent` | a colour written "#rrggbb" | "#f0b84a" | config | property |
| `accent-text` | a colour written "#rrggbb" | "#14110a" | config | property |
| `focus` | a colour written "#rrggbb" | "#7fd1ff" | config | property |
| `font` | text | "system-ui, sans-serif" | config | property |
| `size` | a number | 16 | config | property |
| `radius` | a number | 6 | config | property |
| `line` | a colour written "#rrggbb" | "#1a1420" | config | property |
| `colors` | a list of a child node | (empty) | config | one `color` child node per item |
| `color › name` | text | "" | config | property, or argument 1 |
| `color › value` | a colour written "#rrggbb" | "#ffffff" | config | property, or argument 2 |
| `shade` | a child node | (see fields) | config | child node |
| `shade › shadow` | a colour written "#rrggbb" | "#1a1a40" | config | property |
| `shade › highlight` | a colour written "#rrggbb" | "#fff4d0" | config | property |
| `shade › shadow-pull` | a number | 0.35 | config | property |
| `shade › highlight-pull` | a number | 0.25 | config | property |
| `shade › contrast` | a number | 1 | config | property |
| `shade › saturation` | a number | 1 | config | property |
| `light` | a child node or #null | #null | config | child node |
| `sound` | a child node or #null | #null | config | child node |

### `model`

Written `model "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `file` | text | "" | config | property |
| `rigged` | #true or #false | #false | config | property |
| `height` | a number | 1 | config | property |
| `bounds` | a child node | (see fields) | config | child node |
| `bounds › min` | 3 numbers | -0.5 0 -0.5 | config | child node |
| `bounds › max` | 3 numbers | 0.5 1 0.5 | config | child node |
| `clips` | a list of a child node | (empty) | config | one `clip` child node per item |
| `clip › state` | text | "" | config | property, or argument 1 |
| `clip › duration` | a number | 1 | config | property |
| `clip › loop` | #true or #false | #true | config | property |
| `lods` | a list of a number | (empty) | config | child node |
| `variants` | a whole number | 0 | config | property |

### `sprite`

Written `sprite "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pack` | the id of a pack | "" | config | property |
| `kind` | text | "" | config | property |
| `states` | a list of text | (empty) | config | child node |
| `facings` | a whole number | 1 | config | property |
| `size` | 2 numbers | 32 32 | config | child node |
| `anchor` | 2 numbers | 16 32 | config | child node |

### `pack`

Written `pack "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pixels-per-metre` | a number | 32 | config | property |
| `normals` | #true or #false | #false | config | property |

### `display`

Written `display "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `internal-height` | a whole number | 0 | config | property |
| `max-pixel-ratio` | a number | 2 | config | property |
| `antialias` | #true or #false | #false | config | property |

### `quality`

Written `quality "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `resolution-scale` | a number | 1 | config | property |
| `shadow-map-size` | a whole number | 1024 | config | property |
| `draw-distance` | a number | 80 | config | property |
| `local-shadows` | a whole number | 2 | config | property |
| `local-shadow-size` | a whole number | 256 | config | property |
| `shadow-distance` | a number | 30 | config | property |
| `local-shadow-every` | a whole number | 1 | config | property |

### `render-settings`

Written `render-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `quality` | the id of a quality | "medium" | config | property |
| `snap-distance` | a number | 2 | config | property |

### `palette`

Written `palette "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `keys` | a list of a colour written "#rrggbb" | (empty) | config | one `key` child node per item |
| `rows` | a list of a child node | (empty) | config | one `row` child node per item |
| `row › name` | text | "" | config | property, or argument 1 |
| `row › colors` | a list of a colour written "#rrggbb" | (empty) | config | child node, or argument 2 |

### `budget`

Written `budget "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `calls` | a whole number | 400 | config | property |
| `triangles` | a whole number | 500000 | config | property |
| `textures` | a whole number | 64 | config | property |
| `tick-ms` | a number | 8 | config | property |
| `frame-ms` | a number | 16.7 | config | property |

### `brief`

Written `brief "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `of` | one of "model", "sprite", "picture", "sound", "tune" | "model" | config | property |
| `asset` | text | "" | config | property |
| `reads` | text | "" | config | property |
| `height` | a number | 0 | config | property |
| `pixels` | a whole number | 0 | config | property |
| `states` | a list of text | (empty) | config | child node |
| `triangles` | a whole number | 0 | config | property |
| `sockets` | a list of text | (empty) | config | child node |
| `facings` | a whole number | 0 | config | property |
| `level` | the id of a level | "" | config | property |

### `shape-form`

Written `shape-form "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `size` | 3 numbers | 1 1 1 | config | child node |
| `parts` | a list of a child node | (empty) | config | one `part` child node per item |
| `part › kind` | one of "box", "sphere", "capsule", "cylinder", "cone", "plane", "icosahedron" | "box" | config | property, or argument 1 |
| `part › at` | 3 numbers | 0 0 0 | config | child node |
| `part › turn` | 3 angles in degrees | 0 0 0 | config | child node |
| `part › size` | 3 numbers | 1 1 1 | config | child node |
| `part › color` | a colour written "#rrggbb" or #null | #null | config | property |
| `part › detail` | a whole number | 0 | config | property |

### `first-person-camera`

Written `first-person-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `eye-height` | a number | 1.6 | config | property |
| `pitch-min` | an angle in degrees | -85 | config | property |
| `pitch-max` | an angle in degrees | 85 | config | property |

### `third-person-camera`

Written `third-person-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `height` | a number | 1.5 | config | property |
| `distance` | a number | 4 | config | property |
| `min-distance` | a number | 1.5 | config | property |
| `max-distance` | a number | 8 | config | property |
| `shoulder` | a number | 0 | config | property |
| `pitch` | an angle in degrees | 15 | config | property |
| `pitch-min` | an angle in degrees | -30 | config | property |
| `pitch-max` | an angle in degrees | 70 | config | property |
| `lag` | a number | 0 | config | property |
| `probe-radius` | a number | 0.2 | config | property |
| `probe-return` | a number | 0.3 | config | property |
| `lock-ease` | a number | 0.12 | config | property |

### `strategy-camera`

Written `strategy-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 50 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `distance` | a number | 20 | config | property |
| `min-distance` | a number | 8 | config | property |
| `max-distance` | a number | 50 | config | property |
| `pitch` | an angle in degrees | 55 | config | property |
| `pan-speed` | a number | 1 | config | property |
| `bounds-min` | 2 numbers | 0 0 | config | child node |
| `bounds-max` | 2 numbers | 0 0 | config | child node |

### `top-down-camera`

Written `top-down-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `height` | a number | 15 | config | property |
| `pan-speed` | a number | 1 | config | property |

### `isometric-camera`

Written `isometric-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 45 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `pitch` | an angle in degrees | 35.264 | config | property |
| `distance` | a number | 30 | config | property |
| `pan-speed` | a number | 1 | config | property |

### `free-camera`

Written `free-camera "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fov` | a number | 70 | config | property |
| `near` | a number | 0.05 | config | property |
| `view-height` | a number | 0 | config | property |
| `yaw` | an angle in degrees | 0 | config | property |
| `look` | the id of a axis2 | "" | config | property |
| `move` | the id of a axis2 | "" | config | property |
| `zoom` | the id of a axis | "" | config | property |
| `turn` | the id of a axis | "" | config | property |
| `look-speed` | an angle in degrees | 0.2 | config | property |
| `turn-rate` | an angle in degrees | 120 | config | property |
| `zoom-step` | a number | 1 | config | property |
| `speed` | a number | 6 | config | property |
| `start` | 3 numbers | 0 2 5 | config | child node |
| `pitch` | an angle in degrees | 0 | config | property |
| `pitch-min` | an angle in degrees | -89 | config | property |
| `pitch-max` | an angle in degrees | 89 | config | property |

### `camera-settings`

Written `camera-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `blend` | a number | 0.5 | config | property |
| `shake-angle` | an angle in degrees | 4 | config | property |
| `shake-offset` | a number | 0.08 | config | property |
| `shake-frequency` | a number | 12 | config | property |
| `shake-decay` | a number | 1.5 | config | property |

### `camera-shake`

Written `camera-shake "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `trauma` | a number | 0.4 | config | property |

### `input-context`

Written `input-context "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `active` | #true or #false | #false | config | property |
| `blocks` | #true or #false | #false | config | property |
| `pointer-lock` | #true or #false | #false | config | property |

### `action`

Written `action "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "A", "B", "X", "Y", "LeftBumper", "RightBumper", "LeftTrigger", "RightTrigger", "Select", "Start", "LeftStickPress", "RightStickPress", "DPadUp", "DPadDown", "DPadLeft", "DPadRight", "Home" | (empty) | config | child node |

### `axis`

Written `axis "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "LeftStickX", "LeftStickY", "RightStickX", "RightStickY", "LeftTrigger", "RightTrigger" | (empty) | config | child node |
| `mouse` | one of "none", "wheel", "x", "y" | "none" | config | property |
| `scale` | a number | 1 | config | property |
| `deadzone` | a number | 0.15 | config | property |

### `axis2`

Written `axis2 "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `context` | the id of a input-context | "play" | config | property |
| `keys` | a list of one of "Space", "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ", "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT", "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Enter", "Escape", "Tab", "Backspace", "Delete", "Insert", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "AltLeft", "AltRight", "MetaLeft", "MetaRight", "CapsLock", "Backquote", "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide", "NumpadDecimal", "NumpadEnter", "Mouse0", "Mouse1", "Mouse2" | (empty) | config | child node |
| `pad` | a list of one of "LeftStick", "RightStick", "DPad" | (empty) | config | child node |
| `mouse` | one of "none", "move" | "none" | config | property |
| `scale` | a number | 1 | config | property |
| `deadzone` | a number | 0.15 | config | property |

### `cue`

Written `cue "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `bus` | one of "effects", "music", "interface" | "effects" | config | property |
| `volume` | a number | 1 | config | property |
| `spatial` | #true or #false | #false | config | property |
| `near` | a number | 1 | config | property |
| `far` | a number | 30 | config | property |
| `voices` | a whole number | 4 | config | property |
| `caption` | the id of a text | "" | config | property |
| `synth` | a list of a child node | (empty) | config | one `synth` child node per item |
| `synth › wave` | one of "sine", "square", "triangle", "saw", "noise" | "sine" | config | property |
| `synth › pitch` | a number | 440 | config | property |
| `synth › slide` | a number | 0 | config | property |
| `synth › delay` | a number | 0 | config | property |
| `synth › attack` | a number | 0.01 | config | property |
| `synth › hold` | a number | 0 | config | property |
| `synth › decay` | a number | 0.2 | config | property |
| `synth › volume` | a number | 1 | config | property |
| `synth › cutoff` | a number | 0 | config | property |
| `synth › vibrato` | a number | 0 | config | property |
| `synth › vibrato-rate` | a number | 6 | config | property |
| `synth › repeat` | a whole number | 1 | config | property |
| `synth › gap` | a number | 0 | config | property |
| `sound` | the id of a sound | "" | config | property |
| `vary` | a child node | (see fields) | config | child node |
| `vary › pitch` | a number | 0 | config | property |
| `vary › volume` | a number | 0 | config | property |

### `music`

Written `music "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property |
| `tune` | the id of a tune | "" | config | property |
| `file` | text | "" | config | property |
| `volume` | a number | 1 | config | property |
| `loop` | #true or #false | #true | config | property |
| `fade` | a number | 1.5 | config | property |

### `echo`

Written `echo "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seconds` | a number | 1.5 | config | property |
| `delay` | a number | 0.02 | config | property |
| `level` | a number | 0.35 | config | property |
| `cutoff` | a number | 4000 | config | property |
| `fade` | a number | 0.5 | config | property |

### `audio-settings`

Written `audio-settings "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `voices` | a whole number | 24 | config | property |
| `loops` | a whole number | 8 | config | property |
| `sample-rate` | a whole number | 44100 | config | property |
| `caption-time` | a number | 2.5 | config | property |

### `sound`

Written `sound "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `style` | the id of a sound-style | "" | config | property |
| `variants` | a whole number | 1 | config | property |
| `loop` | a number | 0 | config | property |
| `level` | a number | -14 | config | property |
| `strike` | a list of a child node | (empty) | config | one `strike` child node per item |
| `strike › delay` | a number | 0 | config | property |
| `strike › gain` | a number | 1 | config | property |
| `strike › vary` | a number | 0.3 | config | property |
| `strike › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `strike › size` | a number | 1 | config | property |
| `strike › pitch` | a number | 0 | config | property |
| `strike › force` | a number | 1 | config | property |
| `strike › damp` | a number | 1 | config | property |
| `scatter` | a list of a child node | (empty) | config | one `scatter` child node per item |
| `scatter › delay` | a number | 0 | config | property |
| `scatter › gain` | a number | 1 | config | property |
| `scatter › vary` | a number | 0.3 | config | property |
| `scatter › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `scatter › count` | a whole number | 30 | config | property |
| `scatter › over` | a number | 0.3 | config | property |
| `scatter › size` | a number | 0.1 | config | property |
| `scatter › spread` | a number | 0.5 | config | property |
| `scatter › force` | a number | 0.5 | config | property |
| `scatter › fall` | a number | 0.5 | config | property |
| `scrape` | a list of a child node | (empty) | config | one `scrape` child node per item |
| `scrape › delay` | a number | 0 | config | property |
| `scrape › gain` | a number | 1 | config | property |
| `scrape › vary` | a number | 0.3 | config | property |
| `scrape › material` | one of "metal", "wood", "stone", "glass", "bone", "ice", "cloth", "flesh", "dirt" or #null | #null | config | property, or argument 1 |
| `scrape › length` | a number | 1 | config | property |
| `scrape › size` | a number | 0.4 | config | property |
| `scrape › rate` | a number | 40 | config | property |
| `scrape › peak` | a number | 110 | config | property |
| `scrape › force` | a number | 0.5 | config | property |
| `flow` | a list of a child node | (empty) | config | one `flow` child node per item |
| `flow › delay` | a number | 0 | config | property |
| `flow › gain` | a number | 1 | config | property |
| `flow › vary` | a number | 0.3 | config | property |
| `flow › length` | a number | 1 | config | property |
| `flow › low` | a number | 200 | config | property |
| `flow › high` | a number | 800 | config | property |
| `flow › sway` | a number | 0.5 | config | property |
| `flow › sway-rate` | a number | 0.3 | config | property |
| `flow › attack` | a number | 0.05 | config | property |
| `flow › decay` | a number | 0.3 | config | property |
| `tone` | a list of a child node | (empty) | config | one `tone` child node per item |
| `tone › delay` | a number | 0 | config | property |
| `tone › gain` | a number | 1 | config | property |
| `tone › vary` | a number | 0.3 | config | property |
| `tone › wave` | one of "sine", "square", "triangle", "saw", "noise" | "sine" | config | property |
| `tone › pitch` | a number | 440 | config | property |
| `tone › slide` | a number | 0 | config | property |
| `tone › attack` | a number | 0.01 | config | property |
| `tone › hold` | a number | 0 | config | property |
| `tone › decay` | a number | 0.2 | config | property |
| `tone › cutoff` | a number | 0 | config | property |
| `tone › vibrato` | a number | 0 | config | property |
| `tone › vibrato-rate` | a number | 6 | config | property |
| `tone › repeat` | a whole number | 1 | config | property |
| `tone › gap` | a number | 0 | config | property |

### `sound-style`

Written `sound-style "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `brightness` | a number | 0.5 | config | property |
| `roughness` | a number | 0.3 | config | property |
| `ring` | a number | 1 | config | property |
| `key` | text | "C" | config | property |
| `scale` | one of "major", "minor", "dorian", "phrygian", "lydian", "mixolydian", "harmonic-minor", "minor-pentatonic", "major-pentatonic" | "major" | config | property |
| `echo` | a number | 0.3 | config | property |

### `tune`

Written `tune "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `style` | the id of a sound-style | "" | config | property |
| `tempo` | a number | 90 | config | property |
| `beats` | a whole number | 4 | config | property |
| `bars` | a whole number | 8 | config | property |
| `chords` | text | "I" | config | property |
| `level` | a number | -18 | config | property |
| `layers` | a list of a child node | (empty) | config | one `layer` child node per item |
| `layer › id` | text | "" | config | property, or argument 1 |
| `layer › from` | the id of a intensity | "" | config | property |
| `layer › instrument` | one of "pad", "pluck", "bass", "bell", "lead", "drone", "drum", "shaker" or #null | #null | config | property |
| `layer › pattern` | text | "x" | config | property |
| `layer › notes` | text | "chord" | config | property |
| `layer › octave` | a whole number | 4 | config | property |
| `layer › gain` | a number | 1 | config | property |
| `layer › pan` | a number | 0 | config | property |

### `intensity`

Written `intensity "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | a number | 0 | config | property |
| `fade` | a number | 1 | config | property |

### `setting`

Written `setting "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `type` | one of "toggle", "range", "choice" | "toggle" | config | property |
| `value` | a number | 0 | config | property |
| `min` | a number | 0 | config | property |
| `max` | a number | 1 | config | property |
| `step` | a number | 0.1 | config | property |
| `choice` | text | "" | config | property |
| `options` | a list of a child node | (empty) | config | one `option` child node per item |
| `option › id` | text | "" | config | property, or argument 1 |
| `option › text` | the id of a text | "" | config | property |
| `text` | the id of a text | "" | config | property |
| `effect` | one of "none", "quality", "language", "interface-scale", "reduced-motion", "hold-toggle", "volume", "captions" | "none" | config | property |
| `actions` | a list of the id of a action | (empty) | config | child node |
| `bus` | text | "" | config | property |

### `screen`

Written `screen "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `layer` | one of "menu", "dialog" | "menu" | config | property |
| `title` | the id of a text | "" | config | property |
| `items` | a list of a child node | (empty) | config | one `item` child node per item |
| `item › type` | one of "button", "setting", "binding", "heading", "label", "bar" | "button" | config | property, or argument 1 |
| `item › text` | the id of a text | "" | config | property |
| `item › target` | text | "" | config | property |
| `item › do` | one of "none", "open", "back", "resume", "play", "restart", "menu", "reset-bindings", "reset-settings", "event", "save", "load" | "none" | config | property |
| `item › value` | text | "" | config | property |
| `item › anchor` | one of "top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right", "center" | "top-left" | config | property |

### `hud`

Written `hud "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `items` | a list of a child node | (empty) | config | one `item` child node per item |
| `item › type` | one of "button", "setting", "binding", "heading", "label", "bar" | "button" | config | property, or argument 1 |
| `item › text` | the id of a text | "" | config | property |
| `item › target` | text | "" | config | property |
| `item › do` | one of "none", "open", "back", "resume", "play", "restart", "menu", "reset-bindings", "reset-settings", "event", "save", "load" | "none" | config | property |
| `item › value` | text | "" | config | property |
| `item › anchor` | one of "top-left", "top", "top-right", "bottom-left", "bottom", "bottom-right", "center" | "top-left" | config | property |

### `flow`

Written `flow "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `menu` | the id of a screen | "" | config | property |
| `pause` | the id of a screen | "" | config | property |
| `loading` | the id of a screen | "" | config | property |
| `hud` | the id of a hud | "" | config | property |
| `context` | the id of a input-context | "" | config | property |
| `pause-action` | the id of a action | "" | config | property |
| `back` | the id of a action | "" | config | property |
| `up` | the id of a action | "" | config | property |
| `down` | the id of a action | "" | config | property |
| `left` | the id of a action | "" | config | property |
| `right` | the id of a action | "" | config | property |
| `accept` | the id of a action | "" | config | property |
| `waiting` | the id of a text | "" | config | property |
| `play` | the id of a level | "" | config | property |
| `sound-move` | text | "" | config | property |
| `sound-accept` | text | "" | config | property |
| `sound-back` | text | "" | config | property |

### `campaign`

Written `campaign "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `title` | text | "" | config | property |
| `tagline` | text | "" | config | property |
| `start-map` | the id of a map | "" | config | property |
| `start-spot` | text | "start" | config | property |
| `party` | a list of the id of a character | (empty) | config | child node |
| `party-max` | a whole number | 4 | config | property |
| `bench` | #true or #false | #false | config | property |
| `gold` | a whole number | 0 | config | property |
| `opening` | the id of a scene | "" | config | property |
| `style` | the id of a style | "" | config | property |
| `title-art` | one of "none", "bell-tower" | "none" | config | property |
| `title-party` | a list of the id of a look | (empty) | config | child node |
| `silence` | text | "" | config | property |
| `unknown` | text | "" | config | property |
| `clock` | #true or #false | #false | config | property |
| `starts` | text | "08:00" | config | property |
| `bag` | a list of a child node | (empty) | config | one `carry` child node per item |
| `carry › item` | the id of a item | "" | config | property, or argument 1 |
| `carry › n` | a whole number | 1 | config | property, or argument 2 |

### `ending`

Written `ending "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `title` | text | "" | config | property |
| `pages` | a list of a child node | (empty) | config | one `page` child node per item |
| `page › text` | text | "" | config | property, or argument 1 |
| `page › when` | text | "" | config | property |

### `texture`

Written `texture "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `pattern` | one of "flat", "grass", "earth", "cobble", "brick", "ashlar", "planks", "shingle", "water", "plaster", "flag", "mud", "carpet", "timber", "sand", "cracked" | "flat" | config | property, or argument 1 |
| `color` | text | "stone" | config | property, or argument 2 |
| `accent` | text | "" | config | property, or argument 3 |
| `image` | text | "" | config | property |

### `tile`

Written `tile "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `top` | the id of a texture | "" | config | property |
| `side` | the id of a texture | "" | config | property |
| `height` | a whole number | 0 | config | property |
| `walk` | #true or #false | #true | config | property |
| `cost` | a whole number | 1 | config | property |
| `prop` | the id of a prop | "" | config | property |
| `water` | #true or #false | #false | config | property |
| `becomes` | the id of a tile | "" | config | property |
| `pit` | #true or #false | #false | config | property |

### `prop`

Written `prop "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `shape` | one of "tree", "pine", "bush", "reeds", "flowers", "lamp", "brazier", "barrel", "crate", "sign", "grave", "well", "stocks", "bell", "chest", "chest-open", "lever", "lever-down", "door", "door-open", "statue", "plinth", "boat", "altar", "bed", "table", "candles", "bookcase", "campfire", "stall", "fence", "pillar", "grate", "rubble", "mark", "deadtree", "counter", "pew", "hearth", "window", "anvil", "peak", "grove", "hamlet", "citadel", "shrine", "none", "bonfire", "nest", "hoard", "throne", "banner", "chains", "goose" | "tree" | config | property |
| `color` | text | "" | config | property |
| `accent` | text | "" | config | property |
| `image` | text | "" | config | property |
| `light` | text | "" | config | property |
| `light-size` | a number | 4 | config | property |
| `solid` | #true or #false | #true | config | property |

### `map`

Written `map "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `music` | the id of a music | "" | config | property |
| `sky` | text | "" | config | property |
| `indoor` | #true or #false | #false | config | property |
| `arena` | #true or #false | #false | config | property |
| `mood` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `keys` | a list of a child node | (empty) | config | one `key` child node per item |
| `key › char` | text | "" | config | property, or argument 1 |
| `key › tile` | the id of a tile | "" | config | property, or argument 2 |
| `spots` | a list of a child node | (empty) | config | one `spot` child node per item |
| `spot › char` | text | "" | config | property, or argument 1 |
| `spot › name` | text | "" | config | property, or argument 2 |
| `spot › on` | the id of a tile | "" | config | property, or argument 3 |
| `rows` | a list of a child node | (empty) | config | one `row` child node per item |
| `row › line` | text | "" | config | property, or argument 1 |
| `lifts` | a list of a child node | (empty) | config | one `lift` child node per item |
| `lift › line` | text | "" | config | property, or argument 1 |
| `hour` | text | "" | config | property |
| `minutes` | a whole number | 1 | config | property |
| `climate` | a list of a child node | (empty) | config | one `climate` child node per item |
| `climate › weather` | the id of a weather | "" | config | property, or argument 1 |
| `climate › weight` | a number | 1 | config | property, or argument 2 |
| `climate › when` | text | "" | config | property |
| `travel` | #true or #false | #false | config | property |
| `sight` | a whole number | 5 | config | property |
| `wilds` | a list of a child node | (empty) | config | one `wild` child node per item |
| `wild › tile` | the id of a tile | "" | config | property, or argument 1 |
| `wild › battle` | the id of a battle | "" | config | property, or argument 2 |
| `wild › chance` | a number | 0.08 | config | property |
| `wild › when` | text | "" | config | property |
| `quiet` | a whole number | 6 | config | property |
| `arrive` | the id of a scene | "" | config | property |
| `things` | a list of a child node | (empty) | config | one `thing` child node per item |
| `thing › id` | text | "" | config | property, or argument 1 |
| `thing › at` | text | "" | config | property |
| `thing › name` | text | "" | config | property |
| `thing › look` | the id of a look | "" | config | property |
| `thing › prop` | the id of a prop | "" | config | property |
| `thing › facing` | one of "down", "up", "left", "right" | "down" | config | property |
| `thing › talk` | the id of a talk | "" | config | property |
| `thing › when` | text | "" | config | property |
| `thing › once` | #true or #false | #false | config | property |
| `thing › after` | the id of a prop | "" | config | property |
| `thing › step` | #true or #false | #false | config | property |
| `thing › wander` | #true or #false | #false | config | property |
| `thing › to` | the id of a map | "" | config | property |
| `thing › spot` | text | "" | config | property |
| `thing › solid` | #true or #false | #true | config | property |
| `thing › hidden` | #true or #false | #false | config | property |
| `thing › notice` | text | "" | config | property |
| `thing › trap` | #true or #false | #false | config | property |
| `thing › disarm` | text | "" | config | property |
| `thing › disarmed` | the id of a scene | "" | config | property |
| `thing › lock` | text | "" | config | property |
| `thing › locked` | text | "" | config | property |
| `thing › force` | the id of a scene | "" | config | property |
| `thing › stays` | a list of a child node | (empty) | config | one `stay` child node per item |
| `stay › spot` | text | "" | config | property, or argument 1 |
| `stay › when` | text | "" | config | property |
| `stay › facing` | one of "", "down", "up", "left", "right" | "" | config | property |
| `thing › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |

### `look`

Written `look "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `body` | one of "person", "drowned", "skeleton", "goblin", "warden", "leech", "crab", "wisp", "hound", "slime", "bat", "dragon", "wraith" | "person" | config | property |
| `build` | one of "slim", "broad", "small", "old" | "slim" | config | property |
| `skin` | text | "skin-2" | config | property |
| `hair` | text | "hair-brown" | config | property |
| `eyes` | text | "#2a3448" | config | property |
| `hair-style` | one of "short", "long", "bun", "bald", "shaggy", "braid", "ponytail", "curly" | "short" | config | property |
| `beard` | #true or #false | #false | config | property |
| `glasses` | #true or #false | #false | config | property |
| `face` | one of "oval", "round", "square", "long", "heart", "gaunt" | "oval" | config | property |
| `nose` | one of "straight", "small", "broad", "hooked", "long" | "straight" | config | property |
| `gaze` | one of "open", "round", "narrow", "heavy" | "open" | config | property |
| `brows` | a number | 1 | config | property |
| `mark` | one of "none", "scar", "freckles", "mole", "stubble", "burn", "mask" | "none" | config | property |
| `tall` | a number | 0 | config | property |
| `shoulders` | a number | 0 | config | property |
| `girth` | a number | 0 | config | property |
| `stoop` | a number | 0 | config | property |
| `manner` | one of "calm", "stern", "kind", "nervous", "grin", "sad" | "calm" | config | property |
| `outfit` | one of "tunic", "coat", "robe", "armour", "dress", "rags" | "tunic" | config | property |
| `color` | text | "cloth-blue" | config | property |
| `accent` | text | "cloth-gold" | config | property |
| `legs` | text | "leather" | config | property |
| `plate` | text | "metal" | config | property |
| `hat` | one of "none", "hood", "wide", "cap", "helm", "circlet", "veil", "pointed" | "none" | config | property |
| `hat-color` | text | "" | config | property |
| `cape` | text | "" | config | property |
| `weapon` | one of "none", "sword", "staff", "dagger", "mace", "spear", "lantern", "bow", "hammer" | "none" | config | property |
| `shield` | #true or #false | #false | config | property |
| `scale` | a number | 1 | config | property |
| `sheet` | text | "" | config | property |
| `portrait` | text | "" | config | property |

### `class`

Written `class "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `stats` | a child node | (see fields) | config | child node |
| `stats › hp` | a whole number | 0 | config | property |
| `stats › focus` | a whole number | 0 | config | property |
| `stats › might` | a whole number | 0 | config | property |
| `stats › wit` | a whole number | 0 | config | property |
| `stats › guard` | a whole number | 0 | config | property |
| `stats › speed` | a whole number | 0 | config | property |
| `stats › move` | a whole number | 0 | config | property |
| `stats › jump` | a whole number | 0 | config | property |
| `abilities` | a list of the id of a ability | (empty) | config | child node |
| `wields` | a list of text | (empty) | config | child node |

### `character`

Written `character "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `title` | text | "" | config | property |
| `about` | text | "" | config | property |
| `look` | the id of a look | "" | config | property |
| `class` | the id of a class or #null | #null | config | property |
| `stats` | a child node | (see fields) | config | child node |
| `stats › hp` | a whole number | 0 | config | property |
| `stats › focus` | a whole number | 0 | config | property |
| `stats › might` | a whole number | 0 | config | property |
| `stats › wit` | a whole number | 0 | config | property |
| `stats › guard` | a whole number | 0 | config | property |
| `stats › speed` | a whole number | 0 | config | property |
| `stats › move` | a whole number | 0 | config | property |
| `stats › jump` | a whole number | 0 | config | property |
| `abilities` | a list of the id of a ability | (empty) | config | child node |
| `weapon` | the id of a item or #null | #null | config | property |
| `armour` | the id of a item or #null | #null | config | property |
| `charm` | the id of a item or #null | #null | config | property |
| `bonds` | a list of text | (empty) | config | child node |
| `big` | #true or #false | #false | config | property |
| `poise` | a whole number | 1 | config | property |
| `talk` | the id of a talk or #null | #null | config | property |

### `ability`

Written `ability "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `kind` | one of "strike", "spell", "mend", "aid" | "strike" | config | property |
| `power` | a whole number | 0 | config | property |
| `range` | a whole number | 1 | config | property |
| `min-range` | a whole number | 1 | config | property |
| `shape` | one of "blast", "line", "arc" | "blast" | config | property |
| `controls` | one of "", "ahead", "corners" | "" | config | property |
| `charge` | a whole number | 0 | config | property |
| `returns` | #true or #false | #false | config | property |
| `area` | a whole number | 0 | config | property |
| `cost` | a whole number | 0 | config | property |
| `climb` | a whole number | 2 | config | property |
| `status` | the id of a status or #null | #null | config | property |
| `chance` | a number | 1 | config | property |
| `push` | a whole number | 0 | config | property |
| `time` | a whole number | 5 | config | property |
| `build` | a whole number | 0 | config | property |
| `partner` | the id of a character or #null | #null | config | property |
| `bond` | a whole number | 1 | config | property |
| `fx` | one of "slash", "fire", "light", "water", "arrow", "shade", "ward", "smash" | "slash" | config | property |
| `cue` | the id of a cue | "" | config | property |
| `icon` | one of "auto", "sword", "dagger", "staff", "spear", "mace", "hammer", "bow", "shield", "mail", "coat", "ring", "charm", "bell", "potion", "bowl", "stone", "gem", "key", "scroll", "book", "boot", "speech", "bag", "glass", "flame", "heart", "lantern", "page" | "auto" | config | property |
| `practice` | a list of a child node | (empty) | config | one `practice` child node per item |
| `practice › uses` | a whole number | 1 | config | property, or argument 1 |
| `practice › power` | a whole number | 0 | config | property |
| `practice › range` | a whole number | 0 | config | property |
| `practice › area` | a whole number | 0 | config | property |
| `practice › cost` | a whole number | 0 | config | property |
| `practice › chance` | a number | 0 | config | property |
| `practice › push` | a whole number | 0 | config | property |
| `practice › teaches` | a list of the id of a ability | (empty) | config | child node |

### `status`

Written `status "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `turns` | a whole number | 2 | config | property |
| `good` | #true or #false | #false | config | property |
| `might` | a whole number | 0 | config | property |
| `wit` | a whole number | 0 | config | property |
| `guard` | a whole number | 0 | config | property |
| `speed` | a whole number | 0 | config | property |
| `move` | a whole number | 0 | config | property |
| `hurt` | a whole number | 0 | config | property |
| `stun` | #true or #false | #false | config | property |
| `parry` | #true or #false | #false | config | property |
| `brace` | #true or #false | #false | config | property |
| `color` | text | "#ffffff" | config | property |

### `item`

Written `item "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `kind` | one of "use", "weapon", "armour", "charm", "key" | "use" | config | property |
| `type` | text | "" | config | property |
| `price` | a whole number | 0 | config | property |
| `heal` | a whole number | 0 | config | property |
| `focus` | a whole number | 0 | config | property |
| `cures` | #true or #false | #false | config | property |
| `revive` | #true or #false | #false | config | property |
| `stats` | a child node | (see fields) | config | child node |
| `stats › hp` | a whole number | 0 | config | property |
| `stats › focus` | a whole number | 0 | config | property |
| `stats › might` | a whole number | 0 | config | property |
| `stats › wit` | a whole number | 0 | config | property |
| `stats › guard` | a whole number | 0 | config | property |
| `stats › speed` | a whole number | 0 | config | property |
| `stats › move` | a whole number | 0 | config | property |
| `stats › jump` | a whole number | 0 | config | property |
| `icon` | one of "auto", "sword", "dagger", "staff", "spear", "mace", "hammer", "bow", "shield", "mail", "coat", "ring", "charm", "bell", "potion", "bowl", "stone", "gem", "key", "scroll", "book", "boot", "speech", "bag", "glass", "flame", "heart", "lantern", "page" | "auto" | config | property |
| `icon-color` | text | "" | config | property |
| `grants` | a list of the id of a ability | (empty) | config | child node |
| `teaches` | a list of the id of a ability | (empty) | config | child node |
| `grows` | a child node | (see fields) | config | child node |
| `grows › hp` | a whole number | 0 | config | property |
| `grows › focus` | a whole number | 0 | config | property |
| `grows › might` | a whole number | 0 | config | property |
| `grows › wit` | a whole number | 0 | config | property |
| `grows › guard` | a whole number | 0 | config | property |
| `grows › speed` | a whole number | 0 | config | property |
| `grows › move` | a whole number | 0 | config | property |
| `grows › jump` | a whole number | 0 | config | property |
| `classes` | a list of the id of a class | (empty) | config | child node |
| `keep` | #true or #false | #false | config | property |

### `word`

Written `word "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property, or argument 1 |
| `about` | text | "" | config | property |
| `also` | a list of text | (empty) | config | child node |

### `talk`

Written `talk "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `who` | the id of a character | "" | config | property |
| `opens` | a list of a child node | (empty) | config | one `open` child node per item |
| `open › node` | text | "" | config | property, or argument 1 |
| `open › when` | text | "" | config | property |
| `topics` | a list of a child node | (empty) | config | one `topic` child node per item |
| `topic › word` | the id of a word | "" | config | property, or argument 1 |
| `topic › node` | text | "" | config | property, or argument 2 |
| `topic › when` | text | "" | config | property |
| `unknown` | text | "" | config | property |
| `nodes` | a list of a child node | (empty) | config | one `node` child node per item |
| `node › id` | text | "" | config | property, or argument 1 |
| `node › says` | a list of a child node | (empty) | config | one `say` child node per item |
| `say › text` | text | "" | config | property, or argument 1 |
| `say › who` | text | "" | config | property |
| `say › when` | text | "" | config | property |
| `node › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |
| `node › choices` | a list of a child node | (empty) | config | one `choice` child node per item |
| `choice › text` | text | "" | config | property, or argument 1 |
| `choice › to` | text | "" | config | property, or argument 2 |
| `choice › when` | text | "" | config | property |
| `choice › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |
| `node › ask` | #true or #false | #false | config | property |
| `node › to` | text | "" | config | property |

### `shop`

Written `shop "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `who` | the id of a character | "" | config | property |
| `say` | text | "" | config | property |
| `buys` | #true or #false | #true | config | property |
| `faction` | the id of a faction or #null | #null | config | property |
| `sells` | a list of a child node | (empty) | config | one `sell` child node per item |
| `sell › item` | the id of a item | "" | config | property, or argument 1 |
| `sell › price` | a whole number | 0 | config | property |
| `sell › once` | #true or #false | #false | config | property |
| `sell › when` | text | "" | config | property |

### `quest`

Written `quest "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `stages` | a list of a child node | (empty) | config | one `stage` child node per item |
| `stage › id` | text | "" | config | property, or argument 1 |
| `stage › text` | text | "" | config | property, or argument 2 |
| `stage › done` | #true or #false | #false | config | property |

### `rules`

Written `rules "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `side-blow` | a number | 1.2 | config | property |
| `back-blow` | a number | 1.5 | config | property |
| `front-chance` | a number | 0.88 | config | property |
| `side-chance` | a number | 0.95 | config | property |
| `back-chance` | a number | 1 | config | property |
| `speed-chance` | a number | 0.01 | config | property |
| `height-blow` | a number | 0.1 | config | property |
| `height-most` | a number | 0.3 | config | property |
| `height-range` | a whole number | 2 | config | property |
| `answer-power` | a whole number | 4 | config | property |
| `assist-bond` | a whole number | 1 | config | property |
| `assist-power` | a whole number | 3 | config | property |
| `assist-share` | a number | 0.7 | config | property |
| `assist-top-bond` | a whole number | 3 | config | property |
| `assist-top-share` | a number | 1 | config | property |
| `front-poise` | a whole number | 1 | config | property |
| `side-poise` | a whole number | 2 | config | property |
| `back-poise` | a whole number | 3 | config | property |
| `push-poise` | a whole number | 2 | config | property |
| `duet-reach` | a whole number | 2 | config | property |
| `throw-reach` | a whole number | 2 | config | property |
| `push-wall` | a whole number | 3 | config | property |
| `push-water` | a whole number | 8 | config | property |
| `fall-from` | a whole number | 2 | config | property |
| `push-fall` | a whole number | 3 | config | property |
| `pit-fall` | a whole number | 6 | config | property |
| `rest-time` | a whole number | 3 | config | property |
| `walk-time` | a number | 0.5 | config | property |
| `item-time` | a whole number | 4 | config | property |
| `word-time` | a whole number | 5 | config | property |
| `least-time` | a whole number | 6 | config | property |
| `usual-time` | a whole number | 5 | config | property |
| `focus-back` | a whole number | 1 | config | property |
| `sell-share` | a number | 0.5 | config | property |
| `standing-price` | a number | 0.2 | config | property |
| `notice-range` | a whole number | 3 | config | property |
| `search-range` | a whole number | 1 | config | property |
| `search-minutes` | a whole number | 10 | config | property |

### `scene`

Written `scene "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |

### `battle`

Written `battle "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `map` | the id of a map | "" | config | property |
| `music` | the id of a music | "" | config | property |
| `goal` | text | "" | config | property |
| `target` | text | "" | config | property |
| `foes` | a list of a child node | (empty) | config | one `foe` child node per item |
| `foe › id` | text | "" | config | property, or argument 1 |
| `foe › character` | the id of a character | "" | config | property, or argument 2 |
| `foe › at` | text | "" | config | property, or argument 3 |
| `foe › when` | text | "" | config | property |
| `foe › later` | #true or #false | #false | config | property |
| `foe › rises` | #true or #false | #false | config | property |
| `before` | the id of a scene | "" | config | property |
| `win` | the id of a scene | "" | config | property |
| `lose` | the id of a scene | "" | config | property |
| `beats` | a list of a child node | (empty) | config | one `beat` child node per item |
| `beat › when` | text | "" | config | property, or argument 1 |
| `beat › after` | a whole number | 0 | config | property |
| `beat › warn` | text | "" | config | property |
| `beat › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |
| `pleas` | a list of a child node | (empty) | config | one `plea` child node per item |
| `plea › word` | the id of a word | "" | config | property, or argument 1 |
| `plea › text` | text | "" | config | property |
| `plea › foe` | text | "" | config | property |
| `plea › status` | the id of a status or #null | #null | config | property |
| `plea › hurt` | a whole number | 0 | config | property |
| `plea › when` | text | "" | config | property |
| `plea › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |
| `silence` | text | "" | config | property |
| `gold` | a whole number | 0 | config | property |
| `gold-more` | a whole number | 0 | config | property |
| `loot` | a list of a child node | (empty) | config | one `loot` child node per item |
| `loot › item` | the id of a item | "" | config | property, or argument 1 |
| `loot › n` | a whole number | 1 | config | property |
| `loot › chance` | a number | 1 | config | property |
| `loot › when` | text | "" | config | property |

### `style`

Written `style "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `colors` | a list of a child node | (empty) | config | one `color` child node per item |
| `color › name` | text | "" | config | property, or argument 1 |
| `color › value` | a colour written "#rrggbb" | "#ffffff" | config | property, or argument 2 |
| `shadow` | a colour written "#rrggbb" | "#1a1a40" | config | property |
| `highlight` | a colour written "#rrggbb" | "#fff4d0" | config | property |
| `shadow-pull` | a number | 0.35 | config | property |
| `highlight-pull` | a number | 0.25 | config | property |
| `outline` | a colour written "#rrggbb" | "#1a1420" | config | property |
| `contrast` | a number | 1 | config | property |
| `saturation` | a number | 1 | config | property |
| `ambient` | a colour written "#rrggbb" | "#8090c0" | config | property |
| `ambient-power` | a number | 1 | config | property |
| `sun` | a colour written "#rrggbb" | "#fff0d0" | config | property |
| `sun-power` | a number | 1.6 | config | property |
| `sun-from` | 3 numbers | -0.5 1 0.6 | config | child node |
| `indoor` | a colour written "#rrggbb" | "#5a5070" | config | property |
| `indoor-power` | a number | 1 | config | property |
| `lamp-power` | a number | 1 | config | property |
| `mood` | a number | 1 | config | property |
| `haze` | a colour written "#rrggbb" | "#203040" | config | property |
| `haze-power` | a number | 0 | config | property |
| `vignette` | a number | 0.3 | config | property |
| `dither` | a number | 1 | config | property |
| `levels` | a whole number | 32 | config | property |
| `motes` | a colour written "#rrggbb" | "#ffe0a0" | config | property |
| `mote-count` | a whole number | 0 | config | property |
| `panel` | a colour written "#rrggbb" | "#1c2438" | config | property |
| `panel-low` | a colour written "#rrggbb" | "#1c2438" | config | property |
| `frame` | one of "plain", "filigree" | "plain" | config | property |
| `panel-edge` | a colour written "#rrggbb" | "#c8a860" | config | property |
| `text` | a colour written "#rrggbb" | "#f4ecd8" | config | property |
| `muted` | a colour written "#rrggbb" | "#a8a8b8" | config | property |
| `accent` | a colour written "#rrggbb" | "#ffcf6a" | config | property |
| `font` | text | "VT323" | config | property |
| `title-font` | text | "Jersey 15" | config | property |
| `font-scale` | a number | 1 | config | property |

### `weather`

Written `weather "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `fall` | one of "none", "rain", "snow" | "none" | config | property |
| `amount` | a number | 1 | config | property |
| `fall-color` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `light` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `power` | a number | 1 | config | property |
| `fog` | a number | 0 | config | property |
| `fog-color` | a colour written "#rrggbb" | "#c8d0d8" | config | property |
| `sight` | a whole number | 0 | config | property |

### `daylight`

Written `daylight "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `hours` | a list of a child node | (empty) | config | one `at` child node per item |
| `at › hour` | a number | 0 | config | property, or argument 1 |
| `at › light` | a colour written "#rrggbb" | "#ffffff" | config | property, or argument 2 |
| `at › power` | a number | 1 | config | property, or argument 3 |
| `dawn` | a number | 5 | config | property |
| `day` | a number | 7 | config | property |
| `dusk` | a number | 18 | config | property |
| `night` | a number | 20 | config | property |

### `faction`

Written `faction "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `about` | text | "" | config | property |
| `starts` | a whole number | 50 | config | property |
| `ranks` | a list of a child node | (empty) | config | one `rank` child node per item |
| `rank › at` | a whole number | 0 | config | property, or argument 1 |
| `rank › name` | text | "" | config | property, or argument 2 |
| `rivals` | a list of a child node | (empty) | config | one `rival` child node per item |
| `rival › faction` | the id of a faction | "" | config | property, or argument 1 |
| `rival › share` | a number | 0.5 | config | property, or argument 2 |

### `mentor`

Written `mentor "<id>"`.

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `name` | text | "" | config | property |
| `who` | the id of a character | "" | config | property |
| `say` | text | "" | config | property |
| `lessons` | a list of a child node | (empty) | config | one `lesson` child node per item |
| `lesson › id` | text | "" | config | property, or argument 1 |
| `lesson › ability` | the id of a ability or #null | #null | config | property |
| `lesson › stats` | a child node | (see fields) | config | child node |
| `lesson › stats › hp` | a whole number | 0 | config | property |
| `lesson › stats › focus` | a whole number | 0 | config | property |
| `lesson › stats › might` | a whole number | 0 | config | property |
| `lesson › stats › wit` | a whole number | 0 | config | property |
| `lesson › stats › guard` | a whole number | 0 | config | property |
| `lesson › stats › speed` | a whole number | 0 | config | property |
| `lesson › stats › move` | a whole number | 0 | config | property |
| `lesson › stats › jump` | a whole number | 0 | config | property |
| `lesson › price` | a whole number | 0 | config | property |
| `lesson › minutes` | a whole number | 0 | config | property |
| `lesson › classes` | a list of the id of a class | (empty) | config | child node |
| `lesson › when` | text | "" | config | property |
| `lesson › why` | text | "" | config | property |
| `lesson › steps` | a list of a child node | (empty) | config | one `do` child node per item |
| `do › verb` | text | "" | config | property, or argument 1 |
| `do › a` | text | "" | config | property, or argument 2 |
| `do › b` | text | "" | config | property, or argument 3 |
| `do › n` | a number | 1 | config | property |
| `do › when` | text | "" | config | property |

## Components

### `transform` (Transform)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `position` | 3 numbers | 0 0 0 | state | child node |
| `rotation` | 3 angles in degrees | 0 0 0 | state | child node |
| `scale` | 3 numbers | 1 1 1 | state | child node |

### `parent` (Parent)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `name` (Name)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `value` | text | "" | config | property, or argument 1 |

### `origin` (Origin)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property |
| `spawn` | a whole number | -1 | config | property |
| `seed` | a whole number | 0 | config | property |

### `persist` (Persist)

No fields.

### `shape` (Shape)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `kind` | one of "box", "sphere", "capsule", "cylinder", "cone", "plane", "icosahedron" | "box" | config | property, or argument 1 |
| `size` | 3 numbers | 1 1 1 | config | child node |
| `detail` | a whole number | 0 | config | property |
| `shading` | one of "auto", "flat", "smooth" | "auto" | config | property |
| `form` | the id of a shape-form | "" | config | property |
| `color` | a colour written "#rrggbb" | "#a0a0a0" | config | property |
| `cast-shadow` | #true or #false | #true | config | property |
| `receive-shadow` | #true or #false | #true | config | property |
| `batch` | #true or #false | #false | config | property |

### `art-model` (ArtModel)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `model` | the id of a model | "" | config | property, or argument 1 |
| `scale` | a number | 1 | config | property |
| `bake` | one of "build", "load" | "build" | config | property |
| `vary` | #true or #false | #false | config | property |
| `params` | a list of a child node | (empty) | config | one `param` child node per item |
| `param › name` | text | "" | config | property, or argument 1 |
| `param › value` | a number | 0 | config | property, or argument 2 |
| `batch` | #true or #false | #false | config | property |
| `stand-in` | a number | 0 | config | property |
| `stand-in-size` | a whole number | 64 | config | property |

### `art-sprite` (ArtSprite)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `sprite` | the id of a sprite | "" | config | property, or argument 1 |
| `lit` | #true or #false | #false | config | property |
| `variant` | a whole number | 0 | config | property |

### `art-surface` (ArtSurface)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `tile` | the id of a sprite | "" | config | property, or argument 1 |
| `tile-size` | a number | 1 | config | property |

### `animator` (Animator)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `state` | text | "idle" | state | property |
| `since` | a whole number | 0 | state | property |
| `rate` | a number | 1 | state | property |

### `light` (Light)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `kind` | one of "point", "spot", "directional" | "point" | config | property, or argument 1 |
| `color` | a colour written "#rrggbb" | "#ffffff" | config | property |
| `intensity` | a number | 1 | config | property |
| `range` | a number | 0 | config | property |
| `decay` | a number | 2 | config | property |
| `angle` | an angle in degrees | 30 | config | property |
| `cast-shadow` | #true or #false | #false | config | property |

### `recolor` (Recolor)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `palette` | the id of a palette | "" | config | property, or argument 1 |
| `row` | text | "" | state | property |

### `hidden` (Hidden)

No fields.

### `sound-on` (SoundOn)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `event` | text | "" | config | property, or argument 1 |
| `cue` | the id of a cue | "" | config | property |

### `sounds` (Sounds)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `on` | a list of a child node | (empty) | config | one `on` child node per item |
| `on › event` | text | "" | config | property, or argument 1 |
| `on › cue` | the id of a cue | "" | config | property, or argument 2 |
| `on › field` | text | "" | config | property |
| `on › at` | text | "" | config | property |
| `loop` | a list of the id of a cue | (empty) | config | one `loop` child node per item |

### `echo-zone` (EchoZone)

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `echo` | the id of a echo | "" | config | property, or argument 1 |
| `size` | 3 numbers | 0 0 0 | config | child node |

## Level blocks

### `environment`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `background` | a colour written "#rrggbb" or #null | #null | config | property |
| `fog` | a child node or #null | #null | config | child node |
| `ambient` | a child node or #null | #null | config | child node |
| `sky` | a child node or #null | #null | config | child node |
| `sun` | a child node or #null | #null | config | child node |
| `theme` | #true or #false | #true | config | property |

## Generators

Written `generate "<name>" …` in a level. Phase E7 runs them.

None registered.

## Events

A rule `on "<event>"` may filter on any single-valued field. An entity field is compared with a level name.

### `level-loaded`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | text | "" | config | property |
| `from` | text | "" | config | property |

### `sound-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property |
| `entity` | an entity's name | (none) | state | property |

### `music-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `track` | text | "" | config | property |
| `fade` | a number | -1 | config | property |

### `intensity-requested`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `intensity` | the id of a intensity | "" | config | property |
| `fade` | a number | -1 | config | property |

## Actions

Actions go in the body of an `on` rule. An entity is a level name, or `@field` for an entity field of the event.

### `spawn`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `prefab` | the id of a prefab | "" | config | property, or argument 1 |
| `name` | text or #null | #null | config | property |
| `count` | a whole number | 1 | config | property |
| `anchor` | text or #null | #null | config | property |
| `columns` | a whole number | 0 | config | property |
| `spacing` | a number | 0 | config | property |

### `despawn`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `set`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `add`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |

### `remove`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `entity` | an entity's name | (none) | state | property, or argument 1 |
| `component` | text | "" | config | property, or argument 2 |

### `emit`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `event` | text | "" | config | property, or argument 1 |

### `after`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `seconds` | a number | 0 | config | property, or argument 1 |

### `enable`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rule` | text | "" | config | property, or argument 1 |

### `disable`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `rule` | text | "" | config | property, or argument 1 |

### `load-level`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `level` | the id of a level | "" | config | property, or argument 1 |
| `at` | text | "" | config | property |

### `play-sound`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `cue` | the id of a cue | "" | config | property, or argument 1 |
| `entity` | an entity's name | (none) | state | property |

### `play-music`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `track` | the id of a music | "" | config | property, or argument 1 |
| `fade` | a number | -1 | config | property |

### `stop-music`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `fade` | a number | -1 | config | property |

### `music-intensity`

| Name | Type | Default | Kind | Written as |
|---|---|---|---|---|
| `intensity` | the id of a intensity | "" | config | property, or argument 1 |
| `fade` | a number | -1 | config | property |
