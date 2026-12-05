"""Rotated Planar Surface Code [[d^2, 1, d]] Engine, MWPM Syndrome Decoder & Threshold Scaling."""

from __future__ import annotations

import hashlib
import json
import math
import time
from collections import deque
from dataclasses import dataclass
from typing import Dict, List, Literal, Optional, Sequence, Tuple

SUPPORTED_DISTANCES: Tuple[int, ...] = (3, 5, 7, 9, 11)
THRESHOLD_P: float = 0.01  # 1.0% surface code circuit/phenomenological threshold
PREFACTOR_C: float = 0.1  # p_L ~ 0.1 * (p / p_th)^((d + 1) / 2)

StabilizerType = Literal["X", "Z"]


class Mulberry32:
    """Deterministic 32-bit PRNG matching the TypeScript frontend twin bit-for-bit."""

    def __init__(self, seed: int) -> None:
        self._state: int = seed & 0xFFFFFFFF

    @staticmethod
    def _imul(a: int, b: int) -> int:
        return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF

    def next_float(self) -> float:
        self._state = (self._state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self._state
        t = self._imul(t ^ (t >> 15), t | 1)
        t = (t ^ ((t + self._imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        result = (t ^ (t >> 14)) & 0xFFFFFFFF
        return result / 4294967296.0


@dataclass(frozen=True)
class DataQubit:
    id: int
    row: int
    col: int


@dataclass(frozen=True)
class Stabilizer:
    id: str
    index: int
    stab_type: StabilizerType
    row: float
    col: float
    weight: int
    is_boundary: bool
    data_qubit_ids: Tuple[int, ...]


@dataclass(frozen=True)
class SurfaceCodeLattice:
    distance: int
    data_qubits: Tuple[DataQubit, ...]
    stabilizers: Tuple[Stabilizer, ...]
    x_stabilizers: Tuple[Stabilizer, ...]
    z_stabilizers: Tuple[Stabilizer, ...]
    logical_x_qubits: Tuple[int, ...]
    logical_z_qubits: Tuple[int, ...]


def validate_distance(distance: int) -> int:
    if distance not in SUPPORTED_DISTANCES:
        raise ValueError(
            f"Unsupported surface code distance {distance}. Supported: {list(SUPPORTED_DISTANCES)}"
        )
    return distance


def build_rotated_surface_code(distance: int) -> SurfaceCodeLattice:
    """Construct exact rotated planar surface code [[d^2, 1, d]].

    Data qubits sit at integer coordinates (r, c), r, c in [0, d-1].
    Stabilizers sit at half-integer plaquette centers:
      - Interior weight-4 plaquettes: (r + 0.5, c + 0.5), r, c in [0, d-2].
        (r + c) % 2 == 0 -> X-stabilizer; (r + c) % 2 == 1 -> Z-stabilizer.
      - Top boundary weight-2 X-stabilizers: (-0.5, c + 0.5) for odd c in [1, d-2].
      - Bottom boundary weight-2 X-stabilizers: (d - 0.5, c + 0.5) for even c in [0, d-3].
      - Left boundary weight-2 Z-stabilizers: (r + 0.5, -0.5) for even r in [0, d-3].
      - Right boundary weight-2 Z-stabilizers: (r + 0.5, d - 0.5) for odd r in [1, d-2].
    Total data qubits: d^2. Total stabilizers: d^2 - 1 ((d^2 - 1)/2 X + (d^2 - 1)/2 Z).
    Every X-stabilizer commutes with every Z-stabilizer (even overlap 0 or 2).
    """
    d = validate_distance(distance)
    data_qubits: List[DataQubit] = []
    coord_to_id: Dict[Tuple[int, int], int] = {}

    qid = 0
    for r in range(d):
        for c in range(d):
            data_qubits.append(DataQubit(id=qid, row=r, col=c))
            coord_to_id[(r, c)] = qid
            qid += 1

    x_stabs: List[Stabilizer] = []
    z_stabs: List[Stabilizer] = []

    # Interior weight-4 stabilizers
    for r in range(d - 1):
        for c in range(d - 1):
            q_ids = (
                coord_to_id[(r, c)],
                coord_to_id[(r, c + 1)],
                coord_to_id[(r + 1, c)],
                coord_to_id[(r + 1, c + 1)],
            )
            if (r + c) % 2 == 0:
                idx = len(x_stabs)
                x_stabs.append(
                    Stabilizer(
                        id=f"X-{idx}",
                        index=idx,
                        stab_type="X",
                        row=r + 0.5,
                        col=c + 0.5,
                        weight=4,
                        is_boundary=False,
                        data_qubit_ids=q_ids,
                    )
                )
            else:
                idx = len(z_stabs)
                z_stabs.append(
                    Stabilizer(
                        id=f"Z-{idx}",
                        index=idx,
                        stab_type="Z",
                        row=r + 0.5,
                        col=c + 0.5,
                        weight=4,
                        is_boundary=False,
                        data_qubit_ids=q_ids,
                    )
                )

    # Top boundary weight-2 X-stabilizers (odd c)
    for c in range(1, d - 1, 2):
        idx = len(x_stabs)
        x_stabs.append(
            Stabilizer(
                id=f"X-{idx}",
                index=idx,
                stab_type="X",
                row=-0.5,
                col=c + 0.5,
                weight=2,
                is_boundary=True,
                data_qubit_ids=(coord_to_id[(0, c)], coord_to_id[(0, c + 1)]),
            )
        )

    # Bottom boundary weight-2 X-stabilizers (even c)
    for c in range(0, d - 1, 2):
        idx = len(x_stabs)
        x_stabs.append(
            Stabilizer(
                id=f"X-{idx}",
                index=idx,
                stab_type="X",
                row=d - 0.5,
                col=c + 0.5,
                weight=2,
                is_boundary=True,
                data_qubit_ids=(coord_to_id[(d - 1, c)], coord_to_id[(d - 1, c + 1)]),
            )
        )

    # Left boundary weight-2 Z-stabilizers (even r)
    for r in range(0, d - 1, 2):
        idx = len(z_stabs)
        z_stabs.append(
            Stabilizer(
                id=f"Z-{idx}",
                index=idx,
                stab_type="Z",
                row=r + 0.5,
                col=-0.5,
                weight=2,
                is_boundary=True,
                data_qubit_ids=(coord_to_id[(r, 0)], coord_to_id[(r + 1, 0)]),
            )
        )

    # Right boundary weight-2 Z-stabilizers (odd r)
    for r in range(1, d - 1, 2):
        idx = len(z_stabs)
        z_stabs.append(
            Stabilizer(
                id=f"Z-{idx}",
                index=idx,
                stab_type="Z",
                row=r + 0.5,
                col=d - 0.5,
                weight=2,
                is_boundary=True,
                data_qubit_ids=(coord_to_id[(r, d - 1)], coord_to_id[(r + 1, d - 1)]),
            )
        )

    # Logical X spans top-to-bottom along col 0; Logical Z spans left-to-right along row 0.
    logical_x_qubits = tuple(coord_to_id[(r, 0)] for r in range(d))
    logical_z_qubits = tuple(coord_to_id[(0, c)] for c in range(d))

    all_stabs = tuple(x_stabs + z_stabs)
    return SurfaceCodeLattice(
        distance=d,
        data_qubits=tuple(data_qubits),
        stabilizers=all_stabs,
        x_stabilizers=tuple(x_stabs),
        z_stabilizers=tuple(z_stabs),
        logical_x_qubits=logical_x_qubits,
        logical_z_qubits=logical_z_qubits,
    )


def inject_seeded_errors(
    distance: int,
    physical_error_rate: float,
    seed: int,
) -> Tuple[List[int], List[int]]:
    """Deterministically inject independent X and Z physical Pauli gate errors."""
    d = validate_distance(distance)
    if physical_error_rate < 0.0 or physical_error_rate > 0.5:
        raise ValueError("physical_error_rate must be between 0.0 and 0.5")

    rng = Mulberry32(seed)
    x_errors: List[int] = []
    z_errors: List[int] = []
    total_qubits = d * d
    for qid in range(total_qubits):
        if rng.next_float() < physical_error_rate:
            x_errors.append(qid)
        if rng.next_float() < physical_error_rate:
            z_errors.append(qid)
    return x_errors, z_errors


def extract_syndromes(
    lattice: SurfaceCodeLattice,
    x_errors: Sequence[int],
    z_errors: Sequence[int],
) -> Tuple[List[str], List[str]]:
    """Extract stabilizer parity syndromes via XOR of neighbor data qubits.

    Z-stabilizers detect X-errors; X-stabilizers detect Z-errors.
    Returns (triggered_z_stabilizer_ids, triggered_x_stabilizer_ids).
    """
    x_set = set(x_errors)
    z_set = set(z_errors)

    z_syndromes: List[str] = []
    for stab in lattice.z_stabilizers:
        parity = 0
        for qid in stab.data_qubit_ids:
            if qid in x_set:
                parity ^= 1
        if parity == 1:
            z_syndromes.append(stab.id)

    x_syndromes: List[str] = []
    for stab in lattice.x_stabilizers:
        parity = 0
        for qid in stab.data_qubit_ids:
            if qid in z_set:
                parity ^= 1
        if parity == 1:
            x_syndromes.append(stab.id)

    return z_syndromes, x_syndromes


def _build_decoding_graph(
    lattice: SurfaceCodeLattice,
    error_type: Literal["X", "Z"],
) -> Tuple[
    Tuple[Stabilizer, ...],
    Dict[int, List[Tuple[int, int]]],
    Dict[int, Tuple[str, float, float]],
]:
    """Build exact stabilizer adjacency graph where each edge is a single data qubit.

    For X-errors (detected by Z-stabilizers):
      - Virtual node n = BOUNDARY_TOP (qubits on row 0)
      - Virtual node n+1 = BOUNDARY_BOTTOM (qubits on row d-1)
    For Z-errors (detected by X-stabilizers):
      - Virtual node n = BOUNDARY_LEFT (qubits on col 0)
      - Virtual node n+1 = BOUNDARY_RIGHT (qubits on col d-1)
    """
    d = lattice.distance
    stabs = lattice.z_stabilizers if error_type == "X" else lattice.x_stabilizers
    n = len(stabs)
    b_low = n
    b_high = n + 1

    adj: Dict[int, List[Tuple[int, int]]] = {i: [] for i in range(n + 2)}
    qubit_to_stabs: Dict[int, List[int]] = {q.id: [] for q in lattice.data_qubits}

    for stab in stabs:
        for qid in stab.data_qubit_ids:
            qubit_to_stabs[qid].append(stab.index)

    for q in lattice.data_qubits:
        incident = qubit_to_stabs[q.id]
        if len(incident) == 2:
            u, v = incident[0], incident[1]
            adj[u].append((v, q.id))
            adj[v].append((u, q.id))
        elif len(incident) == 1:
            u = incident[0]
            if error_type == "X":
                b_node = b_low if q.row == 0 else b_high
            else:
                b_node = b_low if q.col == 0 else b_high
            adj[u].append((b_node, q.id))
            adj[b_node].append((u, q.id))

    for node in adj:
        adj[node].sort(key=lambda item: (item[0], item[1]))

    if error_type == "X":
        boundary_meta = {
            b_low: ("BOUNDARY_TOP", -0.65, (d - 1) / 2.0),
            b_high: ("BOUNDARY_BOTTOM", d - 0.35, (d - 1) / 2.0),
        }
    else:
        boundary_meta = {
            b_low: ("BOUNDARY_LEFT", (d - 1) / 2.0, -0.65),
            b_high: ("BOUNDARY_RIGHT", (d - 1) / 2.0, d - 0.35),
        }

    return stabs, adj, boundary_meta


def _bfs_shortest_paths(
    adj: Dict[int, List[Tuple[int, int]]],
    start: int,
    num_real_nodes: int,
) -> Tuple[Dict[int, int], Dict[int, List[int]]]:
    """Shortest unweighted path (Manhattan qubit weight) from start to every node.

    Boundary nodes (node >= num_real_nodes) are terminal sinks so paths between two
    defects stay inside the bulk lattice rather than hopping through a boundary node.
    """
    dist: Dict[int, int] = {start: 0}
    path_edges: Dict[int, List[int]] = {start: []}
    queue: deque[int] = deque([start])

    while queue:
        u = queue.popleft()
        if u >= num_real_nodes and u != start:
            continue
        for v, qid in adj[u]:
            if v not in dist:
                dist[v] = dist[u] + 1
                path_edges[v] = path_edges[u] + [qid]
                queue.append(v)

    return dist, path_edges


def _exact_mwpm_bitmask(
    k: int,
    pair_cost: List[List[int]],
    boundary_cost: List[int],
) -> List[Tuple[int, int]]:
    """Exact minimum-weight matching allowing each defect to match a peer or boundary.

    Returns list of pairs (i, j) where j >= 0 is peer index and j == -1 is boundary.
    Complexity O(k * 2^k); used for k <= 14.
    """
    full_mask = (1 << k) - 1
    inf = 10**9
    dp = [inf] * (1 << k)
    choice: List[Tuple[int, int]] = [(-1, -1)] * (1 << k)
    dp[0] = 0

    for mask in range(1, full_mask + 1):
        # Lowest set bit index i
        lsb = mask & -mask
        i = lsb.bit_length() - 1
        rest = mask ^ lsb

        # Option 1: match defect i to nearest boundary
        best_cost = boundary_cost[i] + dp[rest]
        best_choice = (i, -1)

        # Option 2: match defect i with another defect j in rest
        sub = rest
        while sub:
            bit_j = sub & -sub
            j = bit_j.bit_length() - 1
            cand = pair_cost[i][j] + dp[rest ^ bit_j]
            if cand < best_cost:
                best_cost = cand
                best_choice = (i, j)
            sub ^= bit_j

        dp[mask] = best_cost
        choice[mask] = best_choice

    pairs: List[Tuple[int, int]] = []
    cur = full_mask
    while cur:
        i, j = choice[cur]
        pairs.append((i, j))
        cur ^= 1 << i
        if j >= 0:
            cur ^= 1 << j
    return pairs


def _greedy_2opt_mwpm(
    k: int,
    pair_cost: List[List[int]],
    boundary_cost: List[int],
) -> List[Tuple[int, int]]:
    """Deterministic greedy + 2-opt MWPM solver for large defect sets (k > 14)."""
    # Build candidate edges: (cost, is_boundary_flag, i, j)
    candidates: List[Tuple[int, int, int, int]] = []
    for i in range(k):
        candidates.append((boundary_cost[i], 1, i, -1))
        for j in range(i + 1, k):
            candidates.append((pair_cost[i][j], 0, i, j))
    candidates.sort()

    matched = [False] * k
    pairs: List[Tuple[int, int]] = []

    for _cost, _is_b, i, j in candidates:
        if matched[i]:
            continue
        if j == -1:
            matched[i] = True
            pairs.append((i, -1))
        elif not matched[j]:
            matched[i] = True
            matched[j] = True
            pairs.append((i, j))

    # Deterministic 2-opt local improvement
    def edge_weight(pair: Tuple[int, int]) -> int:
        a, b = pair
        return boundary_cost[a] if b == -1 else pair_cost[a][b]

    improved = True
    max_iters = 64
    iters = 0
    while improved and iters < max_iters:
        improved = False
        iters += 1
        m = len(pairs)
        for p_idx in range(m):
            for q_idx in range(p_idx + 1, m):
                a, b = pairs[p_idx]
                c, d_node = pairs[q_idx]
                cur_w = edge_weight((a, b)) + edge_weight((c, d_node))

                # Evaluate re-pairings of active endpoints
                if b >= 0 and d_node >= 0:
                    alt1 = pair_cost[a][c] + pair_cost[b][d_node]
                    alt2 = pair_cost[a][d_node] + pair_cost[b][c]
                    alt3 = boundary_cost[a] + boundary_cost[b] + pair_cost[c][d_node]
                    alt4 = pair_cost[a][b] + boundary_cost[c] + boundary_cost[d_node]
                    best_alt = min(alt1, alt2)
                    if best_alt < cur_w:
                        if alt1 <= alt2:
                            pairs[p_idx] = (min(a, c), max(a, c))
                            pairs[q_idx] = (min(b, d_node), max(b, d_node))
                        else:
                            pairs[p_idx] = (min(a, d_node), max(a, d_node))
                            pairs[q_idx] = (min(b, c), max(b, c))
                        improved = True
                        break
                    # Check if splitting into boundary matches helps
                    if alt3 < cur_w and alt3 <= alt4:
                        pairs[p_idx] = (a, -1)
                        pairs.append((b, -1))
                        improved = True
                        break
                    if alt4 < cur_w:
                        pairs[q_idx] = (c, -1)
                        pairs.append((d_node, -1))
                        improved = True
                        break
                elif b == -1 and d_node == -1:
                    if pair_cost[a][c] < cur_w:
                        pairs[p_idx] = (min(a, c), max(a, c))
                        pairs.pop(q_idx)
                        improved = True
                        break
                elif b == -1 and d_node >= 0:
                    alt1 = pair_cost[a][c] + boundary_cost[d_node]
                    alt2 = pair_cost[a][d_node] + boundary_cost[c]
                    if min(alt1, alt2) < cur_w:
                        if alt1 <= alt2:
                            pairs[p_idx] = (min(a, c), max(a, c))
                            pairs[q_idx] = (d_node, -1)
                        else:
                            pairs[p_idx] = (min(a, d_node), max(a, d_node))
                            pairs[q_idx] = (c, -1)
                        improved = True
                        break
                elif b >= 0 and d_node == -1:
                    alt1 = pair_cost[a][c] + boundary_cost[b]
                    alt2 = pair_cost[b][c] + boundary_cost[a]
                    if min(alt1, alt2) < cur_w:
                        if alt1 <= alt2:
                            pairs[p_idx] = (min(a, c), max(a, c))
                            pairs[q_idx] = (b, -1)
                        else:
                            pairs[p_idx] = (min(b, c), max(b, c))
                            pairs[q_idx] = (a, -1)
                        improved = True
                        break
            if improved:
                break

    return pairs


def solve_mwpm_for_error_type(
    lattice: SurfaceCodeLattice,
    error_type: Literal["X", "Z"],
    triggered_stabilizer_ids: Sequence[str],
) -> Tuple[List[int], List[Dict[str, object]]]:
    """Run deterministic Manhattan MWPM recovery for either X or Z errors."""
    if not triggered_stabilizer_ids:
        return [], []

    stabs, adj, boundary_meta = _build_decoding_graph(lattice, error_type)
    n = len(stabs)
    b_low = n
    b_high = n + 1

    id_to_idx = {s.id: s.index for s in stabs}
    defect_indices = sorted(id_to_idx[sid] for sid in triggered_stabilizer_ids)
    k = len(defect_indices)

    bfs_dists: List[Dict[int, int]] = []
    bfs_paths: List[Dict[int, List[int]]] = []
    for idx in defect_indices:
        d_map, p_map = _bfs_shortest_paths(adj, idx, n)
        bfs_dists.append(d_map)
        bfs_paths.append(p_map)

    pair_cost: List[List[int]] = [[0] * k for _ in range(k)]
    boundary_cost: List[int] = [0] * k
    boundary_choice: List[int] = [b_low] * k

    for i in range(k):
        d_low = bfs_dists[i][b_low]
        d_high = bfs_dists[i][b_high]
        if d_low <= d_high:
            boundary_cost[i] = d_low
            boundary_choice[i] = b_low
        else:
            boundary_cost[i] = d_high
            boundary_choice[i] = b_high

        for j in range(k):
            if i == j:
                pair_cost[i][j] = 0
            else:
                pair_cost[i][j] = bfs_dists[i][defect_indices[j]]

    if k <= 14:
        matched_pairs = _exact_mwpm_bitmask(k, pair_cost, boundary_cost)
    else:
        matched_pairs = _greedy_2opt_mwpm(k, pair_cost, boundary_cost)

    recovery_parity: Dict[int, int] = {}
    chains: List[Dict[str, object]] = []
    q_lookup = {q.id: q for q in lattice.data_qubits}

    for i, j in matched_pairs:
        src_stab = stabs[defect_indices[i]]
        if j == -1:
            b_node = boundary_choice[i]
            edge_qubits = bfs_paths[i][b_node]
            b_label, b_row, b_col = boundary_meta[b_node]
            last_q = q_lookup[edge_qubits[-1]]
            if error_type == "X":
                target_row = -0.55 if b_node == b_low else lattice.distance - 0.45
                target_col = float(last_q.col)
            else:
                target_row = float(last_q.row)
                target_col = -0.55 if b_node == b_low else lattice.distance - 0.45
            target_id = b_label
            weight = boundary_cost[i]
        else:
            dst_stab = stabs[defect_indices[j]]
            edge_qubits = bfs_paths[i][defect_indices[j]]
            target_id = dst_stab.id
            target_row = dst_stab.row
            target_col = dst_stab.col
            weight = pair_cost[i][j]

        for qid in edge_qubits:
            recovery_parity[qid] = recovery_parity.get(qid, 0) ^ 1

        waypoints: List[Dict[str, float]] = [{"row": src_stab.row, "col": src_stab.col}]
        for qid in edge_qubits:
            q = q_lookup[qid]
            waypoints.append({"row": float(q.row), "col": float(q.col)})
        waypoints.append({"row": target_row, "col": target_col})

        chains.append(
            {
                "correction_type": error_type,
                "source_id": src_stab.id,
                "target_id": target_id,
                "is_boundary_match": j == -1,
                "weight": weight,
                "data_qubit_ids": list(edge_qubits),
                "waypoints": waypoints,
            }
        )

    recovery_qubits = sorted(qid for qid, val in recovery_parity.items() if val == 1)
    return recovery_qubits, chains


def analytic_logical_error_rate(physical_error_rate: float, distance: int) -> float:
    """Google Willow-style surface code error suppression scaling law.

    p_L(p, d) = min(0.5, 0.1 * (p / p_th)^((d + 1) / 2)) with p_th = 0.01.
    """
    validate_distance(distance)
    if physical_error_rate <= 0.0:
        return 0.0
    exponent = (distance + 1) / 2.0
    p_l = PREFACTOR_C * ((physical_error_rate / THRESHOLD_P) ** exponent)
    return min(0.5, p_l)


def compute_lambda_factor(physical_error_rate: float) -> float:
    """Error suppression factor Lambda = p_L(d) / p_L(d + 2) = p_th / p."""
    if physical_error_rate <= 0.0:
        return 100.0
    return THRESHOLD_P / physical_error_rate


def decode_surface_code(
    distance: int = 5,
    physical_error_rate: float = 0.004,
    seed: int = 42,
    injected_x_errors: Optional[Sequence[int]] = None,
    injected_z_errors: Optional[Sequence[int]] = None,
) -> Dict[str, object]:
    """Execute complete Rotated Surface Code error injection, syndrome extraction & MWPM decoding."""
    t0 = time.perf_counter()
    lattice = build_rotated_surface_code(distance)
    max_qid = distance * distance - 1

    if injected_x_errors is not None or injected_z_errors is not None:
        raw_x = list(injected_x_errors or [])
        raw_z = list(injected_z_errors or [])
        for qid in raw_x + raw_z:
            if qid < 0 or qid > max_qid:
                raise ValueError(f"Qubit ID {qid} out of bounds [0, {max_qid}]")
        x_errors = sorted(set(raw_x))
        z_errors = sorted(set(raw_z))
        injection_mode = "manual"
    else:
        x_errors, z_errors = inject_seeded_errors(distance, physical_error_rate, seed)
        injection_mode = "seeded"

    z_syndromes, x_syndromes = extract_syndromes(lattice, x_errors, z_errors)

    recovery_x, x_chains = solve_mwpm_for_error_type(lattice, "X", z_syndromes)
    recovery_z, z_chains = solve_mwpm_for_error_type(lattice, "Z", x_syndromes)

    residual_x = sorted(set(x_errors) ^ set(recovery_x))
    residual_z = sorted(set(z_errors) ^ set(recovery_z))

    residual_z_syndromes, residual_x_syndromes = extract_syndromes(
        lattice, residual_x, residual_z
    )

    # Logical X error flips Z_L (row 0); Logical Z error flips X_L (col 0)
    logical_x_error = (
        sum(1 for qid in lattice.logical_z_qubits if qid in residual_x) % 2 == 1
    )
    logical_z_error = (
        sum(1 for qid in lattice.logical_x_qubits if qid in residual_z) % 2 == 1
    )
    logical_success = (not logical_x_error) and (not logical_z_error)

    lambda_factor = round(compute_lambda_factor(physical_error_rate), 4)
    analytic_p_l = analytic_logical_error_rate(physical_error_rate, distance)
    total_mwpm_weight = int(
        sum(int(c["weight"]) for c in x_chains) + sum(int(c["weight"]) for c in z_chains)
    )

    elapsed_us = round((time.perf_counter() - t0) * 1_000_000.0, 2)

    canonical_digest_payload = json.dumps(
        {
            "d": distance,
            "p": round(physical_error_rate, 8),
            "seed": seed,
            "mode": injection_mode,
            "x_err": x_errors,
            "z_err": z_errors,
            "rec_x": recovery_x,
            "rec_z": recovery_z,
            "ok": logical_success,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    audit_hash = hashlib.sha256(canonical_digest_payload.encode("utf-8")).hexdigest()[:16]

    return {
        "distance": distance,
        "physical_error_rate": physical_error_rate,
        "threshold_p": THRESHOLD_P,
        "seed": seed,
        "injection_mode": injection_mode,
        "counts": {
            "data_qubits": len(lattice.data_qubits),
            "x_stabilizers": len(lattice.x_stabilizers),
            "z_stabilizers": len(lattice.z_stabilizers),
            "total_stabilizers": len(lattice.stabilizers),
            "total_physical_qubits": len(lattice.data_qubits) + len(lattice.stabilizers),
            "injected_x_count": len(x_errors),
            "injected_z_count": len(z_errors),
            "syndrome_defect_count": len(z_syndromes) + len(x_syndromes),
            "residual_defect_count": len(residual_z_syndromes) + len(residual_x_syndromes),
            "matching_chain_count": len(x_chains) + len(z_chains),
            "total_mwpm_weight": total_mwpm_weight,
        },
        "data_qubits": [
            {
                "id": q.id,
                "row": q.row,
                "col": q.col,
                "has_x_error": q.id in x_errors,
                "has_z_error": q.id in z_errors,
                "has_x_recovery": q.id in recovery_x,
                "has_z_recovery": q.id in recovery_z,
            }
            for q in lattice.data_qubits
        ],
        "stabilizers": [
            {
                "id": s.id,
                "stab_type": s.stab_type,
                "row": s.row,
                "col": s.col,
                "weight": s.weight,
                "is_boundary": s.is_boundary,
                "data_qubit_ids": list(s.data_qubit_ids),
                "triggered": (s.id in z_syndromes) or (s.id in x_syndromes),
            }
            for s in lattice.stabilizers
        ],
        "injected_x_errors": x_errors,
        "injected_z_errors": z_errors,
        "z_syndromes": z_syndromes,
        "x_syndromes": x_syndromes,
        "recovery_x": recovery_x,
        "recovery_z": recovery_z,
        "residual_x": residual_x,
        "residual_z": residual_z,
        "residual_syndromes": residual_z_syndromes + residual_x_syndromes,
        "matching_chains": x_chains + z_chains,
        "logical_x_error": logical_x_error,
        "logical_z_error": logical_z_error,
        "logical_success": logical_success,
        "lambda_factor": lambda_factor,
        "analytic_logical_error_rate": analytic_p_l,
        "decoder_latency_us": elapsed_us,
        "audit_hash": audit_hash,
    }


def compute_threshold_curve(
    distances: Sequence[int] = SUPPORTED_DISTANCES,
    p_min: float = 0.0005,
    p_max: float = 0.02,
    points: int = 24,
    focus_p: float = 0.004,
) -> Dict[str, object]:
    """Compute Google Willow-style Error Threshold & Lambda Suppression curves."""
    validated_d = [validate_distance(d) for d in distances]
    if p_min <= 0.0 or p_max <= p_min or p_max > 0.25:
        raise ValueError("Require 0 < p_min < p_max <= 0.25")
    if points < 5 or points > 200:
        raise ValueError("points must be between 5 and 200")
    if focus_p <= 0.0 or focus_p > 0.25:
        raise ValueError("focus_p must be in (0, 0.25]")

    log_min = math.log10(p_min)
    log_max = math.log10(p_max)
    p_grid_set = {
        round(10 ** (log_min + (log_max - log_min) * i / (points - 1)), 8)
        for i in range(points)
    }
    if p_min <= THRESHOLD_P <= p_max:
        p_grid_set.add(THRESHOLD_P)
    if p_min <= focus_p <= p_max:
        p_grid_set.add(round(focus_p, 8))
    p_grid = sorted(p_grid_set)

    series: List[Dict[str, object]] = []
    for d in validated_d:
        curve_points = []
        for p in p_grid:
            p_l = analytic_logical_error_rate(p, d)
            curve_points.append({"p": p, "p_l": p_l})
        focus_pl = analytic_logical_error_rate(focus_p, d)
        series.append(
            {
                "distance": d,
                "physical_qubits_per_logical": 2 * d * d - 1,
                "data_qubits": d * d,
                "ancilla_qubits": d * d - 1,
                "focus_logical_error_rate": focus_pl,
                "logical_cycles_lifetime": round(1.0 / focus_pl, 2) if focus_pl > 0 else 0.0,
                "points": curve_points,
            }
        )

    lam = compute_lambda_factor(focus_p)
    if focus_p < THRESHOLD_P:
        regime = "BELOW_THRESHOLD"
    elif abs(focus_p - THRESHOLD_P) < 1e-9:
        regime = "AT_THRESHOLD"
    else:
        regime = "ABOVE_THRESHOLD"

    # Compute required odd code distance for industrial logical error rate targets
    targets = [1e-6, 1e-9, 1e-12]
    target_recommendations: List[Dict[str, object]] = []
    for target_pl in targets:
        if focus_p >= THRESHOLD_P:
            target_recommendations.append(
                {
                    "target_p_l": target_pl,
                    "achievable": False,
                    "required_distance": None,
                    "physical_qubits_per_logical": None,
                }
            )
        else:
            # 0.1 * (p / p_th)^((d+1)/2) <= target_pl
            ratio = focus_p / THRESHOLD_P
            needed_exp = math.log(target_pl / PREFACTOR_C) / math.log(ratio)
            raw_d = max(3, math.ceil(2.0 * needed_exp - 1.0))
            if raw_d % 2 == 0:
                raw_d += 1
            target_recommendations.append(
                {
                    "target_p_l": target_pl,
                    "achievable": True,
                    "required_distance": raw_d,
                    "physical_qubits_per_logical": 2 * raw_d * raw_d - 1,
                }
            )

    return {
        "threshold_p": THRESHOLD_P,
        "prefactor_c": PREFACTOR_C,
        "focus_p": focus_p,
        "lambda_factor": round(lam, 4),
        "regime": regime,
        "willow_reference_lambda": 2.14,
        "series": series,
        "target_recommendations": target_recommendations,
    }


def compute_transmon_decoherence_fidelity(
    t1_us: float = 120.0,
    t2_us: float = 95.0,
    cycle_ns: float = 1100.0,
    temp_mk: float = 15.0,
    freq_ghz: float = 5.0,
) -> Dict[str, object]:
    """Closed-form superconducting transmon T1/T2 Lindblad cycle fidelity & thermal noise model.

    Uses Nielsen (2002) single-qubit Pauli-transfer eigenvalues:
      lambda_x = lambda_y = exp(-t / T2_eff), lambda_z = exp(-t / T1)
      F_pro = (1 + exp(-t/T1) + 2*exp(-t/T2_eff)) / 4
      F_avg = (2 * F_pro + 1) / 3 = (3 + exp(-t/T1) + 2*exp(-t/T2_eff)) / 6
    """
    if t1_us <= 0.0 or t2_us <= 0.0:
        raise ValueError("t1_us and t2_us must be strictly positive")
    if cycle_ns <= 0.0:
        raise ValueError("cycle_ns must be strictly positive")
    if temp_mk <= 0.0 or freq_ghz <= 0.0:
        raise ValueError("temp_mk and freq_ghz must be strictly positive")

    t2_eff_us = min(t2_us, 2.0 * t1_us)
    t_us = cycle_ns / 1000.0

    exp_t1 = math.exp(-t_us / t1_us)
    exp_t2 = math.exp(-t_us / t2_eff_us)
    gamma_phi_inv_us = max(0.0, (1.0 / t2_eff_us) - (1.0 / (2.0 * t1_us)))
    t_phi_us = (1.0 / gamma_phi_inv_us) if gamma_phi_inv_us > 1e-12 else None

    process_fidelity = (1.0 + exp_t1 + 2.0 * exp_t2) / 4.0
    average_fidelity = (2.0 * process_fidelity + 1.0) / 3.0
    amplitude_damping_prob = 1.0 - exp_t1
    phase_damping_prob = 0.5 * (1.0 - math.exp(-t_us * gamma_phi_inv_us))
    cycle_decoherence_error = 1.0 - process_fidelity

    hf_over_kb_mk = 47.992 * freq_ghz
    exponent = min(700.0, hf_over_kb_mk / temp_mk)
    thermal_photon_occupation = 1.0 / (math.exp(exponent) - 1.0)
    thermal_excitation_error = thermal_photon_occupation / (1.0 + 2.0 * thermal_photon_occupation)
    effective_physical_error_rate = min(0.5, cycle_decoherence_error + thermal_excitation_error)

    return {
        "t1_us": t1_us,
        "t2_us": t2_us,
        "t2_effective_us": t2_eff_us,
        "t_phi_us": t_phi_us,
        "cycle_ns": cycle_ns,
        "temp_mk": temp_mk,
        "freq_ghz": freq_ghz,
        "amplitude_damping_prob": amplitude_damping_prob,
        "phase_damping_prob": phase_damping_prob,
        "process_fidelity": process_fidelity,
        "average_fidelity": average_fidelity,
        "cycle_decoherence_error": cycle_decoherence_error,
        "thermal_photon_occupation": thermal_photon_occupation,
        "thermal_excitation_error": thermal_excitation_error,
        "effective_physical_error_rate": effective_physical_error_rate,
    }


def compute_physical_logical_overhead(
    distance: int,
    logical_qubits: int = 1,
) -> Dict[str, object]:
    """Compute exact rotated surface-code [[d^2, 1, d]] physical-to-logical qubit overhead."""
    d = validate_distance(distance)
    if logical_qubits < 1:
        raise ValueError("logical_qubits must be >= 1")
    data_per_logical = d * d
    ancilla_per_logical = d * d - 1
    physical_per_logical = 2 * d * d - 1
    correctable_weight_t = (d - 1) // 2
    return {
        "distance": d,
        "logical_qubits": logical_qubits,
        "data_qubits_per_logical": data_per_logical,
        "ancilla_qubits_per_logical": ancilla_per_logical,
        "physical_qubits_per_logical": physical_per_logical,
        "correctable_weight_t": correctable_weight_t,
        "code_rate": 1.0 / physical_per_logical,
        "total_data_qubits": logical_qubits * data_per_logical,
        "total_ancilla_qubits": logical_qubits * ancilla_per_logical,
        "total_physical_qubits": logical_qubits * physical_per_logical,
    }


def run_monte_carlo_batch(
    distance: int = 5,
    physical_error_rate: float = 0.006,
    base_seed: int = 1000,
    shots: int = 32,
) -> Dict[str, object]:
    """Run deterministic seeded Monte-Carlo syndrome replay batch across consecutive seeds."""
    d = validate_distance(distance)
    if shots < 1 or shots > 500:
        raise ValueError("shots must be between 1 and 500")
    failures = 0
    defect_sum = 0
    weight_sum = 0
    zero_residual = True
    sample_shots: List[Dict[str, object]] = []

    for offset in range(shots):
        shot_seed = base_seed + offset
        res = decode_surface_code(
            distance=d,
            physical_error_rate=physical_error_rate,
            seed=shot_seed,
        )
        counts = res["counts"]  # type: ignore[assignment]
        if not bool(res["logical_success"]):
            failures += 1
        if int(counts["residual_defect_count"]) != 0:  # type: ignore[index]
            zero_residual = False
        defect_sum += int(counts["syndrome_defect_count"])  # type: ignore[index]
        weight_sum += int(counts["total_mwpm_weight"])  # type: ignore[index]
        if offset < 12:
            sample_shots.append(
                {
                    "seed": shot_seed,
                    "injected_x_count": int(counts["injected_x_count"]),  # type: ignore[index]
                    "injected_z_count": int(counts["injected_z_count"]),  # type: ignore[index]
                    "syndrome_defects": int(counts["syndrome_defect_count"]),  # type: ignore[index]
                    "total_mwpm_weight": int(counts["total_mwpm_weight"]),  # type: ignore[index]
                    "logical_success": bool(res["logical_success"]),
                }
            )

    return {
        "distance": d,
        "physical_error_rate": physical_error_rate,
        "base_seed": base_seed,
        "shots": shots,
        "logical_failures": failures,
        "logical_success_rate": round((shots - failures) / shots, 6),
        "empirical_logical_error_rate": round(failures / shots, 6),
        "analytic_logical_error_rate": analytic_logical_error_rate(physical_error_rate, d),
        "mean_syndrome_defects": round(defect_sum / shots, 4),
        "mean_matching_weight": round(weight_sum / shots, 4),
        "zero_residual_verified": zero_residual,
        "sample_shots": sample_shots,
    }
