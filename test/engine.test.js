import test from "node:test";
import assert from "node:assert/strict";
import { clamp, circleHit, sweptCircleHit, scoreCatch, formatScore, formatClock, difficulty } from "../src/engine.js";

test("clamp keeps the receiver on the field", () => { assert.equal(clamp(-2,0,10),0); assert.equal(clamp(12,0,10),10); assert.equal(clamp(4,0,10),4); });
test("circle collision accounts for radius and padding", () => { assert.equal(circleHit({x:0,y:0,r:5},{x:9,y:0,r:3},1),true); assert.equal(circleHit({x:0,y:0,r:2},{x:9,y:0,r:2}),false); });
test("swept collision catches a football crossing a player between frames", () => { assert.equal(sweptCircleHit({x:0,y:0,r:2},{x:20,y:0,r:2},{x:10,y:0,r:3}),true); assert.equal(sweptCircleHit({x:0,y:10,r:2},{x:20,y:10,r:2},{x:10,y:0,r:3}),false); });
test("catch scores increase every three catches and cap at x5", () => { assert.equal(scoreCatch(0),100); assert.equal(scoreCatch(3),200); assert.equal(scoreCatch(30),500); assert.equal(scoreCatch(0,true),150); });
test("score and clock formatting are scoreboard ready", () => { assert.equal(formatScore(42),"0042"); assert.equal(formatClock(60),"01:00"); assert.equal(formatClock(.1),"00:01"); assert.equal(formatClock(-2),"00:00"); });
test("difficulty progresses without exceeding designed range", () => { assert.deepEqual(difficulty(0),{defenderSpeed:90,ballSpeed:470}); assert.deepEqual(difficulty(60),{defenderSpeed:170,ballSpeed:525}); assert.deepEqual(difficulty(999),difficulty(60)); });
