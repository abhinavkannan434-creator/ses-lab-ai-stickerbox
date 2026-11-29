#!/usr/bin/env python3
"""Dependency-free STL triangle, volume, watertight-edge and bed check."""

import argparse
import math
import re
import struct
import sys
from collections import Counter
from pathlib import Path


FLOAT = re.compile(
    rb"vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)",
    re.IGNORECASE,
)


def read_triangles(path):
    data = path.read_bytes()
    if len(data) < 84:
        raise ValueError("file is too small to be an STL")
    count = struct.unpack_from("<I", data, 80)[0]
    if count > 0 and len(data) == 84 + 50 * count:
        triangles = []
        offset = 84
        for _ in range(count):
            values = struct.unpack_from("<12fH", data, offset)
            triangles.append((values[3:6], values[6:9], values[9:12]))
            offset += 50
        return triangles
    vertices = [tuple(float(n) for n in match) for match in FLOAT.findall(data)]
    if len(vertices) < 3 or len(vertices) % 3:
        raise ValueError("could not parse complete binary or ASCII STL facets")
    return [tuple(vertices[i : i + 3]) for i in range(0, len(vertices), 3)]


def require_one_shell(triangles):
    """Join facets only along exact shared STL edges, never by point contact."""
    parent = list(range(len(triangles)))
    owners = {}

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, (a, b, c) in enumerate(triangles):
        for u, v in ((a, b), (b, c), (c, a)):
            edge = (u, v) if u < v else (v, u)
            parent[root(i)] = root(owners.setdefault(edge, i))
    components = len({root(i) for i in range(len(parent))})
    if components != 1:
        raise ValueError(f"one-piece part requires one edge-connected surface; found {components}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stl", type=Path)
    parser.add_argument("--bed-x", type=float, required=True)
    parser.add_argument("--bed-y", type=float, required=True)
    parser.add_argument("--bed-z", type=float, required=True)
    args = parser.parse_args()
    try:
        bed = (args.bed_x, args.bed_y, args.bed_z)
        if not all(math.isfinite(v) and v > 0 for v in bed):
            raise ValueError("usable build volume must have three positive, finite dimensions")
        if not args.stl.is_file() or args.stl.stat().st_size == 0:
            raise ValueError("missing or empty STL")
        triangles = read_triangles(args.stl)
        if not triangles:
            raise ValueError("STL has no triangles")

        edge_counts = Counter()
        orientation = Counter()
        mins = [math.inf, math.inf, math.inf]
        maxs = [-math.inf, -math.inf, -math.inf]
        volume6 = 0.0
        for tri in triangles:
            for point in tri:
                if len(point) != 3 or not all(math.isfinite(v) for v in point):
                    raise ValueError("nonfinite vertex")
                for axis, value in enumerate(point):
                    mins[axis] = min(mins[axis], value)
                    maxs[axis] = max(maxs[axis], value)
            keys = tri
            for a, b in ((keys[0], keys[1]), (keys[1], keys[2]), (keys[2], keys[0])):
                edge = tuple(sorted((a, b)))
                if a == b:
                    raise ValueError("collapsed triangle edge")
                edge_counts[edge] += 1
                orientation[edge] += 1 if a < b else -1
            a, b, c = tri
            volume6 += (
                a[0] * (b[1] * c[2] - b[2] * c[1])
                - a[1] * (b[0] * c[2] - b[2] * c[0])
                + a[2] * (b[0] * c[1] - b[1] * c[0])
            )
        dimensions = [maxs[i] - mins[i] for i in range(3)]
        if not all(d > 1e-5 for d in dimensions):
            raise ValueError(f"degenerate/zero-dimension mesh: {dimensions}")
        volume = volume6 / 6
        if not math.isfinite(volume) or volume <= 1e-5:
            raise ValueError(f"nonpositive/invalid signed volume: {volume}")
        boundary = sum(1 for count in edge_counts.values() if count != 2)
        if boundary:
            raise ValueError(f"mesh is not closed/manifold under edge-count test ({boundary} unmatched/nonmanifold edges)")
        if any(orientation.values()):
            raise ValueError("shared edge does not have opposite facet directions")
        require_one_shell(triangles)
        if any(size > limit for size, limit in zip(dimensions, bed)):
            raise ValueError(f"XYZ envelope {dimensions} mm exceeds build volume {bed} mm")
        print(
            f"PASS {args.stl}: triangles={len(triangles)} volume={volume:.2f} mm^3 "
            f"bounds={dimensions[0]:.2f}x{dimensions[1]:.2f}x{dimensions[2]:.2f} mm watertight_edges=PASS shells=1"
        )
    except (OSError, ValueError, struct.error) as exc:
        print(f"FAIL {args.stl}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
