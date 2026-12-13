# Sequence pixel audit — seeded rerun

- Workflow run: [49055433188](https://github.com/manisha935259-glitch/fx-library/actions/runs/49055433188)
- Audited code commit: `93b2949a334d86417ff6e3c3724e81552c1848f9`
- Seed: `1`; 60 no-replacement variants per engine; 17 engines / 1,020 variants total.
- Pixel sampling: 320×180; 11 stills at 0%, 10%, …, 100%; STATIC is the maximum mean RGB difference across every pair, using the unchanged 1.2% threshold.
- EDGE-GAP checks sentinel pink in all 11 stills. Engine failure limits remain >10% STATIC or >2% EDGE-GAP.
- The historical run that produced the initial user-reported counts did not expose its sample-level data. Variant details below are from this documented, deterministic seed-1 rerun and are not presented as recovered historical IDs.

## Per-engine Summary

SEQUENCE AUDIT
| Engine | n | STATIC (11-point max pair) | Legacy STATIC (25/50/75) | EDGE-GAP | OK | motion min | median | max |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| straightHorizontal | 60 | 0 | 3 | 0 | 60 | 1.85% | 3.91% | 5.74% |
| verticalStrip | 60 | 3 | 3 | 0 | 57 | 0.92% | 2.96% | 5.17% |
| sCurve | 60 | 0 | 1 | 0 | 60 | 2.66% | 4.38% | 6.71% |
| zigzagRoadmap | 60 | 3 | 6 | 0 | 57 | 0.91% | 2.99% | 5.48% |
| staircaseUp | 60 | 0 | 3 | 0 | 60 | 1.44% | 3.43% | 5.79% |
| spiralPath | 60 | 1 | 7 | 0 | 59 | 0.91% | 3.36% | 5.52% |
| carousel3D | 60 | 2 | 0 | 0 | 58 | 1.09% | 3.57% | 6.33% |
| tunnelTrack | 60 | 0 | 0 | 0 | 60 | 2.31% | 4.08% | 5.22% |
| filmstrip | 60 | 0 | 6 | 0 | 60 | 1.68% | 5.59% | 8.42% |
| stackedCards | 60 | 0 | 0 | 0 | 60 | 2.76% | 4.42% | 6.89% |
| parallaxStrip | 60 | 0 | 0 | 0 | 60 | 2.27% | 4.39% | 6.12% |
| circularOrbit | 60 | 0 | 1 | 0 | 60 | 1.54% | 3.93% | 6.19% |
| diagonalRoadmap | 60 | 0 | 1 | 0 | 60 | 1.49% | 4.21% | 6.33% |
| waveTrack | 60 | 0 | 0 | 0 | 60 | 3.08% | 4.57% | 6.62% |
| radialTimeline | 60 | 2 | 5 | 0 | 58 | 0.91% | 2.77% | 4.92% |
| offsetArc | 60 | 0 | 4 | 0 | 60 | 1.25% | 2.61% | 4.27% |
| squareCircuit | 60 | 3 | 0 | 0 | 57 | 1.02% | 2.73% | 4.46% |


Current tuning retained all parameter choice counts: travelSpeed `1.15/1.5`, pauseTime `0.08/0.18` seconds, activeScale `1.25/1.45`, and minimum layout step `500 px` (gap 1.5 scales that step to 562.5 px). Card sizes are now 210×160 px on standard tracks and 135×115 px on squareCircuit, before `itemSize`. Browser-free acceptance checked 5,100 sequence variants for travel, endpoint/monotonic behavior, pauses, and maximum-scale overlap.

## Parameter-level diagnosis

The current STATIC rows are genuine under the revised 11-point measure (their largest all-pairs frame difference stays below 1.2%). “Legacy-only” rows passed the revised measure but failed the old 25/50/75 comparison, so those are sampling false positives. Each line includes the exact seeded parameters and measured deltas.

### spiralPath

```text
11-POINT STATIC (1/60)
spiralPath-37787: itemCount=18, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=linear, direction=forward, maxPair=0.913%, legacy25-50=1.066%, legacy25-75=1.175%
LEGACY-ONLY / SAMPLING FALSE POSITIVE (6/60)
spiralPath-116238: itemCount=13, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeOutSine, direction=backward, legacy25-50=0.865%, legacy25-75=0.895%, maxPair=3.585%
spiralPath-42150: itemCount=13, travelSpeed=1.15, pauseTime=0.08, gap=1.5, easing=linear, direction=backward, legacy25-50=1.168%, legacy25-75=1.191%, maxPair=3.430%
spiralPath-131266: itemCount=5, travelSpeed=1.15, pauseTime=0.08, gap=1.1, easing=easeOutSine, direction=forward, legacy25-50=0.714%, legacy25-75=0.995%, maxPair=4.279%
spiralPath-16560: itemCount=15, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeInOutCubic, direction=forward, legacy25-50=1.039%, legacy25-75=0.934%, maxPair=3.140%
spiralPath-08290: itemCount=5, travelSpeed=1.15, pauseTime=0.08, gap=1.1, easing=easeInOutCubic, direction=backward, legacy25-50=0.120%, legacy25-75=0.380%, maxPair=2.420%
spiralPath-80138: itemCount=5, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=easeInOutCubic, direction=backward, legacy25-50=0.165%, legacy25-75=0.535%, maxPair=3.322%
```

### filmstrip

```text
11-POINT STATIC (0/60)
none
LEGACY-ONLY / SAMPLING FALSE POSITIVE (6/60)
filmstrip-138966: itemCount=5, travelSpeed=1.5, pauseTime=0.08, gap=1.5, easing=linear, direction=backward, legacy25-50=0.568%, legacy25-75=1.046%, maxPair=7.929%
filmstrip-20954: itemCount=13, travelSpeed=1.15, pauseTime=0.18, gap=1.1, easing=easeInOutCubic, direction=backward, legacy25-50=0.971%, legacy25-75=1.028%, maxPair=5.753%
filmstrip-28534: itemCount=5, travelSpeed=1.5, pauseTime=0.08, gap=1.5, easing=easeInOutSine, direction=backward, legacy25-50=0.440%, legacy25-75=0.850%, maxPair=6.426%
filmstrip-59054: itemCount=5, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=easeInOutSine, direction=backward, legacy25-50=0.386%, legacy25-75=0.699%, maxPair=5.650%
filmstrip-112142: itemCount=5, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=linear, direction=backward, legacy25-50=0.585%, legacy25-75=0.977%, maxPair=7.417%
filmstrip-58672: itemCount=15, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeInOutCubic, direction=backward, legacy25-50=1.050%, legacy25-75=1.182%, maxPair=4.924%
```

### verticalStrip

```text
11-POINT STATIC (3/60)
verticalStrip-28344: itemCount=11, travelSpeed=1.15, pauseTime=0.18, gap=1.1, easing=easeOutSine, direction=backward, maxPair=1.200%, legacy25-50=1.727%, legacy25-75=1.151%
verticalStrip-59319: itemCount=18, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=linear, direction=forward, maxPair=1.013%, legacy25-50=2.673%, legacy25-75=2.781%
verticalStrip-62005: itemCount=16, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=linear, direction=backward, maxPair=0.923%, legacy25-50=2.619%, legacy25-75=2.718%
LEGACY-ONLY / SAMPLING FALSE POSITIVE (3/60)
verticalStrip-116070: itemCount=13, travelSpeed=1.15, pauseTime=0.08, gap=1.5, easing=easeOutSine, direction=backward, legacy25-50=0.864%, legacy25-75=0.895%, maxPair=3.571%
verticalStrip-43580: itemCount=15, travelSpeed=1.15, pauseTime=0.18, gap=1.1, easing=easeOutSine, direction=forward, legacy25-50=0.722%, legacy25-75=0.650%, maxPair=2.544%
verticalStrip-51700: itemCount=15, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=easeOutSine, direction=backward, legacy25-50=1.173%, legacy25-75=0.932%, maxPair=3.793%
```

### diagonalRoadmap

```text
11-POINT STATIC (0/60)
none
LEGACY-ONLY / SAMPLING FALSE POSITIVE (1/60)
diagonalRoadmap-119814: itemCount=5, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeOutSine, direction=backward, legacy25-50=0.598%, legacy25-75=1.149%, maxPair=5.409%
```

### radialTimeline

```text
11-POINT STATIC (2/60)
radialTimeline-61760: itemCount=23, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=easeInOutSine, direction=forward, maxPair=0.913%, legacy25-50=1.369%, legacy25-75=1.478%
radialTimeline-25248: itemCount=23, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=linear, direction=forward, maxPair=0.913%, legacy25-50=1.087%, legacy25-75=1.197%
LEGACY-ONLY / SAMPLING FALSE POSITIVE (4/60)
radialTimeline-73558: itemCount=5, travelSpeed=1.5, pauseTime=0.08, gap=1.5, easing=linear, direction=forward, legacy25-50=0.165%, legacy25-75=0.535%, maxPair=3.395%
radialTimeline-132834: itemCount=5, travelSpeed=1.15, pauseTime=0.08, gap=1.1, easing=easeInOutCubic, direction=forward, legacy25-50=0.165%, legacy25-75=0.535%, maxPair=2.895%
radialTimeline-47388: itemCount=15, travelSpeed=1.15, pauseTime=0.18, gap=1.1, easing=easeInOutSine, direction=forward, legacy25-50=1.003%, legacy25-75=0.917%, maxPair=2.031%
radialTimeline-115506: itemCount=9, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=easeInOutSine, direction=forward, legacy25-50=0.834%, legacy25-75=1.145%, maxPair=2.909%
```

### zigzagRoadmap

```text
11-POINT STATIC (3/60)
zigzagRoadmap-61977: itemCount=16, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=linear, direction=backward, maxPair=0.913%, legacy25-50=2.129%, legacy25-75=2.234%
zigzagRoadmap-38709: itemCount=16, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=linear, direction=backward, maxPair=0.923%, legacy25-50=2.298%, legacy25-75=2.398%
zigzagRoadmap-20158: itemCount=29, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeInOutCubic, direction=forward, maxPair=0.924%, legacy25-50=2.089%, legacy25-75=2.193%
LEGACY-ONLY / SAMPLING FALSE POSITIVE (6/60)
zigzagRoadmap-68386: itemCount=13, travelSpeed=1.5, pauseTime=0.08, gap=1.1, easing=easeInOutCubic, direction=forward, legacy25-50=1.189%, legacy25-75=0.963%, maxPair=3.556%
zigzagRoadmap-76890: itemCount=5, travelSpeed=1.5, pauseTime=0.08, gap=1.1, easing=easeInOutSine, direction=backward, legacy25-50=0.787%, legacy25-75=0.537%, maxPair=4.607%
zigzagRoadmap-44138: itemCount=13, travelSpeed=1.15, pauseTime=0.08, gap=1.1, easing=easeInOutCubic, direction=backward, legacy25-50=0.608%, legacy25-75=0.631%, maxPair=2.482%
zigzagRoadmap-06474: itemCount=9, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=linear, direction=backward, legacy25-50=0.657%, legacy25-75=0.921%, maxPair=2.634%
zigzagRoadmap-43546: itemCount=9, travelSpeed=1.5, pauseTime=0.08, gap=1.5, easing=easeOutSine, direction=forward, legacy25-50=0.585%, legacy25-75=0.802%, maxPair=2.242%
zigzagRoadmap-57626: itemCount=5, travelSpeed=1.5, pauseTime=0.08, gap=1.1, easing=easeInOutCubic, direction=forward, legacy25-50=0.776%, legacy25-75=0.382%, maxPair=3.513%
```

### squareCircuit

```text
11-POINT STATIC (3/60)
squareCircuit-47235: itemCount=30, travelSpeed=1.5, pauseTime=0.18, gap=1.1, easing=easeOutSine, direction=forward, maxPair=1.100%, legacy25-50=1.846%, legacy25-75=2.621%
squareCircuit-47873: itemCount=24, travelSpeed=1.15, pauseTime=0.18, gap=1.5, easing=easeInOutCubic, direction=backward, maxPair=1.098%, legacy25-50=1.971%, legacy25-75=2.104%
squareCircuit-66076: itemCount=27, travelSpeed=1.5, pauseTime=0.18, gap=1.5, easing=easeOutSine, direction=backward, maxPair=1.019%, legacy25-50=2.074%, legacy25-75=2.217%
LEGACY-ONLY / SAMPLING FALSE POSITIVE (0/60)
none
```

## Outcome

The final seeded pixel run passed. Every engine is at or below both failure limits; all EDGE-GAP counts are zero. STATIC counts are 14/1,020 overall, with no engine above 10%. Sequence variant counts are unchanged at 3,870,720; total FX variants remain 4,484,032.
