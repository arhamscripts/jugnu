import { successorsOf } from '../../compiler/ir/controlFlow';
import type { IRFunction, Terminator } from '../../compiler/shared/types';

export interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  id: number; // of the block
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

/** When a jump happens: always, or only if the condition of its branch is true or false. */
export type EdgeKind = 'always' | 'true' | 'false';

export interface Edge {
  from: number;
  to: number;
  kind: EdgeKind;
  isBack: boolean; // goes back up, as the end of a loop does
  points: Point[];
}

export interface GraphLayout extends Size {
  boxes: Box[];
  edges: Edge[];
}

const MARGIN = 32; // leaves room above the first box for an edge that goes back to it
const LAYER_GAP = 52;
const BOX_GAP = 28;
const PORT = 14; // how far from the middle of a box an edge starts when there are two
const LANE = 14;
const SWEEPS = 4; // more of them hardly change the picture

/** One place in a layer: a block, or a point where a long edge passes the layer. */
interface Slot {
  width: number;
  layer: number;
  middle: number;
  above: Slot[];
  below: Slot[];
}

/**
 * Decides where the blocks of a function go, so that edges lead down and cross few others. This
 * is the layered method of Sugiyama: find the loops, put blocks in layers, order each layer, and
 * only then choose positions.
 */
export function layoutGraph(fn: IRFunction, sizeOf: (blockId: number) => Size): GraphLayout {
  const { order, isBack } = walk(fn);
  const layerOf = findLayers(fn, order, isBack);
  const sizes = new Map(fn.blocks.map(({ id }) => [id, sizeOf(id)]));

  const layers: Slot[][] = [];
  const addSlot = (layer: number, width: number): Slot => {
    const slot = { layer, width, middle: 0, above: [], below: [] };
    (layers[layer] ??= []).push(slot);
    return slot;
  };
  const connect = (above: Slot, below: Slot) => {
    above.below.push(below);
    below.above.push(above);
  };

  const slotOf = new Map(order.map((id) => [id, addSlot(get(layerOf, id), get(sizes, id).width)]));
  const jumps = allJumps(fn, order).map((jump) => ({ ...jump, isBack: isBack(jump.from, jump.to) }));
  // An edge that skips layers gets a place of its own in each, so that no box covers it.
  const passes = jumps.map(({ from, to, isBack: goesUp }) => {
    if (goesUp) return [];
    const between: Slot[] = [];
    let last = get(slotOf, from);
    for (let layer = last.layer + 1; layer < get(layerOf, to); layer += 1) {
      const pass = addSlot(layer, 0);
      connect(last, pass);
      between.push(pass);
      last = pass;
    }
    connect(last, get(slotOf, to));
    return between;
  });

  orderLayers(layers);
  placeSlots(layers);

  const heights = layers.map(() => 0);
  for (const [id, { height }] of sizes) {
    heights[get(layerOf, id)] = Math.max(heights[get(layerOf, id)], height);
  }
  const tops: number[] = [];
  let bottom = MARGIN - LAYER_GAP;
  for (const height of heights) {
    tops.push(bottom + LAYER_GAP);
    bottom += LAYER_GAP + height;
  }

  const boxes = order.map((id): Box => {
    const { middle, layer } = get(slotOf, id);
    const size = get(sizes, id);
    return { id, x: middle - size.width / 2, y: tops[layer], ...size };
  });
  const boxOf = new Map(boxes.map((box) => [box.id, box]));
  const right = Math.max(...layers.flat().map(({ middle, width }) => middle + width / 2));
  const lanes = findLanes(
    jumps.map(({ from, to, isBack: goesUp }) =>
      goesUp ? { top: get(layerOf, to), bottom: get(layerOf, from) } : null,
    ),
  );

  const edges = jumps.map((jump, index): Edge => {
    const source = get(boxOf, jump.from);
    const target = get(boxOf, jump.to);
    const start = { x: startOf(jump, jumps, slotOf), y: source.y + source.height };
    const layer = get(layerOf, jump.from);
    const leave = { x: start.x, y: tops[layer] + heights[layer] };
    const lane = lanes[index];
    const middle = target.x + target.width / 2;
    if (lane === null) {
      const between = passes[index].flatMap(({ middle: x, layer: passed }) => [
        { x, y: tops[passed] },
        { x, y: tops[passed] + heights[passed] },
      ]);
      return { ...jump, points: [start, leave, ...between, { x: middle, y: target.y }] };
    }
    // Back up on the right of everything, turning only in the gaps between the layers.
    const x = right + LANE * (lane + 1.5);
    const shift = (lane % 3) * 5; // so that edges turning in the same gap do not become one line
    const down = leave.y + 20 + shift;
    const up = target.y - 14 - shift;
    const end = middle + target.width / 4;
    return {
      ...jump,
      points: [
        start, { x: start.x, y: down }, { x, y: down }, { x, y: up }, { x: end, y: up },
        { x: end, y: target.y },
      ],
    };
  });

  const laneCount = Math.max(0, ...lanes.map((lane) => (lane === null ? 0 : lane + 2)));
  return {
    boxes,
    edges,
    width: right + laneCount * LANE + MARGIN,
    height: bottom + MARGIN,
  };
}

type Jump = Pick<Edge, 'from' | 'to' | 'kind'>;

function jumpsOf(from: number, terminator: Terminator): Jump[] {
  switch (terminator.op) {
    case 'jump':
      return [{ from, to: terminator.target, kind: 'always' }];
    case 'branch':
      return [
        { from, to: terminator.ifTrue, kind: 'true' },
        { from, to: terminator.ifFalse, kind: 'false' },
      ];
    case 'return':
      return [];
  }
}

function allJumps(fn: IRFunction, order: number[]): Jump[] {
  const terminators = new Map(fn.blocks.map(({ id, terminator }) => [id, terminator]));
  return order.flatMap((id) => jumpsOf(id, get(terminators, id)));
}

/**
 * Visits the blocks in depth-first order. `order` puts a block before those it jumps to, except
 * where a jump goes back to a block that is still being visited. Those jumps close the loops.
 * It keeps its own stack, because a long program would overflow that of the browser.
 */
function walk(fn: IRFunction) {
  const successors = new Map(
    // Reversed twice, here and at the end, so the block for `sahi` comes first and goes left.
    fn.blocks.map(({ id, terminator }) => [id, successorsOf(terminator).reverse()]),
  );
  const state = new Map<number, 'open' | 'done'>();
  const back = new Set<string>();
  const finished: number[] = [];

  // Starting from every block also finds those that can never run.
  for (const { id: root } of [fn.blocks[0], ...fn.blocks.slice(1).reverse()]) {
    if (state.has(root)) continue;
    const path = [{ id: root, next: 0 }];
    state.set(root, 'open');
    while (path.length > 0) {
      const visit = path[path.length - 1];
      const target = get(successors, visit.id).at(visit.next);
      if (target === undefined) {
        state.set(visit.id, 'done');
        finished.push(visit.id);
        path.pop();
        continue;
      }
      visit.next += 1;
      if (state.get(target) === 'open') back.add(`${visit.id}-${target}`);
      if (state.has(target)) continue;
      state.set(target, 'open');
      path.push({ id: target, next: 0 });
    }
  }
  return {
    order: finished.reverse(),
    isBack: (from: number, to: number) => back.has(`${from}-${to}`),
  };
}

/** Every block goes one layer below the lowest block that jumps down to it. */
function findLayers(
  fn: IRFunction,
  order: number[],
  isBack: (from: number, to: number) => boolean,
): Map<number, number> {
  const layerOf = new Map(order.map((id) => [id, 0]));
  for (const { from, to } of allJumps(fn, order)) {
    if (!isBack(from, to)) layerOf.set(to, Math.max(get(layerOf, to), get(layerOf, from) + 1));
  }
  return layerOf;
}

/** Puts every slot near the slots it is connected to, which removes most crossings. */
function orderLayers(layers: Slot[][]): void {
  const sortBy = (layer: Slot[], side: 'above' | 'below', neighbours: Slot[]) => {
    const position = new Map(neighbours.map((slot, index) => [slot, index]));
    const wanted = new Map(
      layer.map((slot, index) => [
        slot,
        average(slot[side].map((other) => get(position, other))) ?? index,
      ]),
    );
    layer.sort((a, b) => get(wanted, a) - get(wanted, b));
  };
  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    for (let i = 1; i < layers.length; i += 1) sortBy(layers[i], 'above', layers[i - 1]);
    for (let i = layers.length - 2; i >= 0; i -= 1) sortBy(layers[i], 'below', layers[i + 1]);
  }
}

/** Moves every slot towards the middle of its neighbours, keeping the order and the gaps. */
function placeSlots(layers: Slot[][]): void {
  const place = (layer: Slot[], wanted: number[]) => {
    const gap = (i: number) => (layer[i - 1].width + layer[i].width) / 2 + BOX_GAP;
    const fromLeft = [...wanted];
    for (let i = 1; i < layer.length; i += 1) {
      fromLeft[i] = Math.max(wanted[i], fromLeft[i - 1] + gap(i));
    }
    const fromRight = [...wanted];
    for (let i = layer.length - 2; i >= 0; i -= 1) {
      fromRight[i] = Math.min(wanted[i], fromRight[i + 1] - gap(i + 1));
    }
    // Both keep the gaps, so their average does too, and it pulls to neither side.
    layer.forEach((slot, i) => (slot.middle = (fromLeft[i] + fromRight[i]) / 2));
  };
  for (const layer of layers) place(layer, layer.map(() => 0));
  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    for (const side of ['above', 'below'] as const) {
      for (const layer of side === 'above' ? layers : layers.toReversed()) {
        place(
          layer,
          layer.map((slot) => average(slot[side].map(({ middle }) => middle)) ?? slot.middle),
        );
      }
    }
  }
  const left = Math.min(...layers.flat().map(({ middle, width }) => middle - width / 2));
  for (const slot of layers.flat()) slot.middle += MARGIN - left;
}

/** Gives every loop its own lane on the right. Loops that are not beside each other share one. */
function findLanes(loops: ({ top: number; bottom: number } | null)[]): (number | null)[] {
  const lanes: { top: number; bottom: number }[][] = [];
  const found: (number | null)[] = loops.map(() => null);
  const shortestFirst = loops
    .flatMap((loop, index) => (loop ? [{ ...loop, index }] : []))
    .sort((a, b) => a.bottom - a.top - (b.bottom - b.top));
  for (const { top, bottom, index } of shortestFirst) {
    const isFree = (lane: { top: number; bottom: number }[]) =>
      lane.every((other) => bottom < other.top - 1 || top > other.bottom + 1);
    let lane = lanes.findIndex(isFree);
    if (lane === -1) lane = lanes.push([]) - 1;
    lanes[lane].push({ top, bottom });
    found[index] = lane;
  }
  return found;
}

/** Two edges from one box start side by side, in the order of the places they lead to. */
function startOf(jump: Jump & { isBack: boolean }, jumps: Jump[], slotOf: Map<number, Slot>): number {
  const { middle } = get(slotOf, jump.from);
  const other = jumps.find(({ from, kind }) => from === jump.from && kind !== jump.kind);
  if (!other) return middle;
  const goal = (to: number) => get(slotOf, to).middle;
  const isLeft =
    goal(jump.to) === goal(other.to) ? jump.kind === 'true' : goal(jump.to) < goal(other.to);
  return jump.isBack || !isLeft ? middle + PORT : middle - PORT;
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function get<Key, Value>(map: ReadonlyMap<Key, Value>, key: Key): Value {
  const value = map.get(key);
  if (value === undefined) throw new Error('The graph has a jump to a block that does not exist');
  return value;
}
