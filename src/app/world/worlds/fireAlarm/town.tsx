import { useEffect, useMemo } from "react";
import { Cloud, Ground, Label, PAL } from "../../kit";
import { bakedMat, Builder, type V3 } from "./build";
import { BEAM_Z, MEET, ROOM_Z, SITES } from "./layout";

/*
 * 동네 한 블록: 집(거실 · 부엌)과 학교(과학실 · 교실)를 앞벽 없이 잘라 보여 준다.
 * 마당 · 운동장 · 모이는 곳 · 길 · 나무 · 먼 집들까지 모두 한 덩어리로 굽는다 (움직이지 않는 것).
 */

const C = {
  houseWall: "#f6dfb9", living: "#f9efd8", kitchen: "#e2efe6", wood: "#d8b483", woodMid: "#b98552", woodDark: "#8f6238",
  tileA: "#f3eee2", tileB: "#e3dccb", steel: "#aeb6bf", white: "#fbf9f4", glass: "#bfe3f2", dark: "#39424d",
  schoolWall: "#f3ead9", lab: "#e4edf4", labFloor: "#d5dee4", classWall: "#f8f0da", classFloor: "#dfc08f", blue: "#4f7fb3",
  board: "#2f6b4f", metal: "#9aa3ad", red: "#e5533d", yellow: "#f6c544", green: "#4caf6a", pink: "#f09aa9", sky: "#7ab6ec", orange: "#f08c2e",
} as const;

/** 집 옆벽: 뒤는 지붕 밑까지, 앞은 낮게 비스듬히 잘랐다 (z · y) */
const HOUSE_SIDE: [number, number][] = [[-340, 0], [0, 0], [0, 100], [-170, 372], [-340, 262]];
const HOUSE_DIV: [number, number][] = [[-340, 0], [-110, 0], [-110, 265], [-170, 372], [-340, 262]];
const SCHOOL_SIDE: [number, number][] = [[-340, 0], [0, 0], [0, 100], [-105, 265], [-340, 265]];
const SCHOOL_DIV: [number, number][] = [[-340, 0], [-110, 0], [-110, 265], [-340, 265]];

function windowAt(b: Builder, x: number, y: number, z: number, w: number, h: number) {
  b.box([w + 12, h + 12, 3], [x, y, z], C.white);
  b.box([w, h, 4], [x, y, z + 0.4], C.glass);
  b.box([3, h, 5], [x, y, z + 0.6], C.white);
  b.box([w, 3, 5], [x, y, z + 0.6], C.white);
  b.box([w + 18, 5, 9], [x, y - h / 2 - 8, z + 2], C.white);
}

function stool(b: Builder, x: number, z: number, hex: string) {
  b.cyl(16, 5, [x, 45, z], hex, { seg: 12 });
  b.cyl(3, 43, [x, 21.5, z], C.metal, { seg: 6 });
  b.cyl(12, 2, [x, 5, z], C.metal, { seg: 10 });
}

function table(b: Builder, x: number, z: number, w: number, d: number, top: string) {
  b.box([w, 5, d], [x, 74, z], top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box([6, 68, 6], [x + sx * (w / 2 - 7), 38, z + sz * (d / 2 - 7)], C.woodDark);
}

/** 박공지붕을 얹은 작은 집 (먼 곳 · 길 건너) */
function miniHouse(b: Builder, x: number, z: number, w: number, d: number, h: number, wall: string, roof: string) {
  b.box([w, h, d], [x, h / 2, z], wall);
  b.shift(0, 0, z, () => b.wallX([[-d / 2 - 14, h - 4], [d / 2 + 14, h - 4], [0, h + d * 0.42]], x, w + 24, roof));
  b.box([w * 0.2, h * 0.3, 3], [x - w * 0.22, h * 0.56, z + d / 2 + 1], C.glass);
  b.box([w * 0.2, h * 0.3, 3], [x + w * 0.22, h * 0.56, z + d / 2 + 1], C.glass);
  b.box([w * 0.16, h * 0.5, 3], [x, h * 0.25, z + d / 2 + 1], C.woodDark);
}

/** 불꽃 센서를 다는 팔: 옆벽에서 뻗어 나온다 (방을 가로지르면 뒷벽 장치를 가린다) */
function beam(b: Builder) {
  b.box([134, 10, 10], [-133, 260, BEAM_Z], C.woodMid);
  b.box([46, 7, 7], [-181, 241, BEAM_Z], C.woodMid, [0, 0, Math.PI / 4]);
  b.box([5, 62, 18], [-196.5, 238, BEAM_Z], C.woodMid);
}

function house(b: Builder) {
  // 바닥 턱 · 뒷벽 · 옆벽
  b.box([796, 6, 10], [-510, 3, 5], PAL.curb);
  b.box([804, 265, 12], [-510, 132.5, -346], C.houseWall);
  b.wallX(HOUSE_SIDE, -906, 12, C.houseWall);
  b.wallX(HOUSE_SIDE, -114, 12, C.houseWall);
  b.wallX(HOUSE_DIV, -520, 10, C.houseWall);
  // 지붕: 뒤쪽 반만 (앞은 잘라 냈다)
  const a = Math.atan(0.642), dir: [number, number] = [Math.sin(a), Math.cos(a)];
  b.box([832, 12, 234], [-510, 247 + 6 + 116 * dir[0], -366 + 116 * dir[1]], PAL.roof, [-a, 0, 0]);
  for (const s of [44, 96, 148, 200]) b.box([834, 3, 7], [-510, 261 + s * dir[0], -366 + s * dir[1]], "#b8502f", [-a, 0, 0]);
  b.box([834, 16, 8], [-510, 382, -170], "#b8502f");
  b.box([800, 3, 226], [-510, 247 - 1 + 113 * dir[0], -362 + 113 * dir[1]], "#e6cfa6", [-a, 0, 0]);
  for (let x = -880; x <= -140; x += 92.5) b.box([7, 9, 222], [x, 247 - 5 + 111 * dir[0], -360 + 111 * dir[1]], C.woodMid, [-a, 0, 0]);
  b.box([52, 120, 52], [-770, 330, -318], PAL.brick);
  b.box([62, 10, 62], [-770, 394, -318], "#a9573c");

  // 거실
  b.shift(-710, 0, ROOM_Z, () => {
    b.box([380, 4, 340], [0, 2, 0], C.wood);
    b.box([374, 259, 2], [-3, 131.5, -169], C.living);
    b.box([374, 10, 3], [-3, 9, -168], C.white);
    b.box([214, 1.4, 144], [-70, 4.6, -32], "#f2c39a");
    b.box([184, 1.5, 114], [-70, 4.8, -32], "#f8dfc4");
    // 소파
    b.box([172, 34, 72], [-75, 23, -128], "#6fa5c9");
    b.box([172, 52, 18], [-75, 58, -158], "#5f96bb");
    for (const sx of [-1, 1]) b.box([18, 52, 74], [-75 + sx * 95, 32, -128], "#5f96bb");
    b.box([38, 28, 10], [-122, 56, -144], C.yellow, [-0.25, 0, 0.08]);
    b.box([38, 28, 10], [-30, 56, -144], C.pink, [-0.25, 0, -0.1]);
    // 탁자
    b.box([98, 6, 52], [-75, 40, -42], C.woodMid);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box([6, 36, 6], [-75 + sx * 42, 19, -42 + sz * 20], C.woodDark);
    b.box([24, 4, 17], [-92, 45, -40], C.red, [0, 0.3, 0]);
    b.cyl(5, 8, [-52, 47, -46], C.white, { seg: 10 });
    // 책장
    b.box([98, 192, 30], [118, 100, -153], C.woodMid);
    b.box([86, 178, 2], [118, 100, -137.5], "#7a5330");
    const books = [C.red, C.sky, C.yellow, C.green, C.pink, "#2c4770", C.orange, C.white];
    [14, 58, 102, 146].forEach((y, row) => {
      b.box([86, 4, 26], [118, y, -150], C.wood);
      for (let k = 0; k < 8; k++) {
        const hgt = 24 + ((k * 7 + row * 3) % 5) * 3;
        if ((k + row) % 7 === 6) continue;
        b.box([8, hgt, 20], [80 + k * 10.4, y + 2 + hgt / 2, -147], books[(k + row * 3) % books.length]);
      }
    });
    // 스탠드 · 창 · 액자 · 화분
    b.cyl(14, 4, [-172, 6, -140], C.dark, { seg: 12 });
    b.cyl(2.2, 150, [-172, 81, -140], C.dark, { seg: 6 });
    b.cyl(22, 30, [-172, 166, -140], "#f8d67a", { seg: 12, r2: 12 });
    windowAt(b, -75, 168, -168, 112, 70);
    for (const sx of [-1, 1]) b.box([20, 96, 6], [-75 + sx * 68, 166, -165], C.pink);
    b.box([46, 36, 3], [36, 176, -167.5], C.woodDark);
    b.box([38, 28, 3.6], [36, 176, -167.2], "#8ec5f0");
    b.box([38, 10, 3.8], [36, 167, -167.1], "#8fc46a");
    b.cyl(5, 0.6, [46, 182, -165.2], C.yellow, { seg: 10, rot: [Math.PI / 2, 0, 0] });
    b.cyl(14, 26, [166, 17, 70], PAL.brick, { seg: 10, r2: 17 });
    b.blob(20, [166, 50, 70], "#5fae5a");
    b.blob(14, [174, 72, 64], "#74bf63");
  });

  // 부엌
  b.shift(SITES.house.x, 0, ROOM_Z, () => {
    b.box([400, 4, 340], [0, 2, 0], C.tileA);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) b.box([80, 0.6, 85], [-160 + i * 80, 4.3, -127.5 + j * 85], C.tileB);
    b.box([394, 259, 2], [0, 131.5, -169], C.kitchen);
    b.box([306, 34, 2.6], [-45, 108, -168.6], "#cfe3ea");
    // 조리대 · 가스레인지 · 개수대
    b.box([300, 84, 58], [-45, 46, -140], "#ecdcc0");
    for (const x of [-18, 30, 78]) b.box([1.6, 66, 1], [x, 46, -110.6], "#c9b697");
    for (const x of [-170, -30, 18, 66]) b.box([3, 14, 3], [x + 6, 66, -109.5], C.metal);
    b.box([306, 6, 62], [-45, 91, -139], C.steel);
    b.box([72, 88, 60], [-90, 44, -139], "#f4f3ee");
    b.box([52, 34, 2], [-90, 38, -108.6], C.dark);
    b.box([52, 4, 4], [-90, 62, -107], C.metal);
    for (const x of [-112, -98, -82, -68]) b.cyl(3, 3, [x, 78, -108], C.dark, { seg: 8, rot: [Math.PI / 2, 0, 0] });
    b.box([68, 3, 56], [-90, 95, -139], "#2b3138");
    b.cyl(17, 8, [-90, 100.5, -140], "#4a525c", { seg: 14 });
    b.cyl(14.5, 1, [-90, 104.2, -140], "#e9c46a", { seg: 14 });
    b.box([26, 3, 5], [-62, 102, -134], C.dark, [0, 0.25, 0]);
    b.box([56, 3, 38], [36, 94.6, -140], "#d5dbe1");
    b.box([46, 2, 28], [36, 95.4, -140], "#8f9aa5");
    b.cyl(2, 24, [36, 106, -161], C.metal, { seg: 6 });
    b.box([3, 3, 18], [36, 117, -153], C.metal);
    // 창 · 선반
    windowAt(b, 55, 158, -168, 100, 62);
    b.box([62, 4, 16], [-160, 150, -160], C.woodMid);
    b.cyl(6, 16, [-178, 160, -160], C.red, { seg: 8 });
    b.cyl(6, 20, [-160, 162, -160], C.yellow, { seg: 8 });
    b.cyl(6, 14, [-142, 159, -160], C.sky, { seg: 8 });
    // 냉장고
    b.box([72, 184, 66], [160, 96, -135], "#e6ecf1");
    b.box([72.8, 2, 66.8], [160, 118, -135], "#b9c3cc");
    b.box([3, 42, 4], [130, 152, -100.6], C.metal);
    b.box([3, 30, 4], [130, 96, -100.6], C.metal);
    // 식탁
    table(b, 40, 72, 124, 76, "#d9a877");
    stool(b, 8, 134, C.sky);
    stool(b, 74, 132, C.pink);
    b.cyl(14, 6, [40, 79.5, 72], C.white, { seg: 12, r2: 18 });
    b.blob(6, [34, 85, 70], C.orange);
    b.blob(6, [45, 85, 76], C.red);
    b.blob(5.5, [42, 86, 66], C.yellow);
    b.box([92, 1.2, 52], [-112, 4.7, 122], "#9cc7b5");
    beam(b);
  });
}

function school(b: Builder) {
  // 뒤쪽 본관 (2층) · 방 옆벽
  b.box([924, 560, 300], [570, 280, -490], C.schoolWall);
  b.box([930, 10, 304], [570, 276, -490], C.blue);
  b.box([938, 16, 314], [570, 568, -490], PAL.curb);
  b.cyl(42, 64, [905, 608, -520], "#c9d3da", { seg: 14 });
  b.box([120, 40, 80], [300, 596, -540], "#d9d3c7");
  for (const x of [190, 320, 450, 690, 820, 950]) windowAt(b, x, 410, -339.4, 80, 96);
  b.box([316, 60, 4], [570, 505, -339], C.blue);
  b.box([904, 6, 10], [570, 3, 5], PAL.curb);
  b.wallX(SCHOOL_SIDE, 114, 12, C.schoolWall);
  b.wallX(SCHOOL_SIDE, 1026, 12, C.schoolWall);
  b.wallX(SCHOOL_DIV, 520, 10, C.schoolWall);

  // 과학실
  b.shift(SITES.school.x, 0, ROOM_Z, () => {
    b.box([400, 4, 340], [0, 2, 0], C.labFloor);
    b.box([394, 259, 2], [0, 131.5, -169], C.lab);
    b.box([394, 12, 3], [0, 10, -168], "#b7c4cd");
    // 실험대
    b.box([300, 84, 58], [-45, 46, -140], "#c9d3da");
    for (const x of [-120, -45, 30]) b.box([1.6, 70, 1], [x, 46, -110.6], "#a9b6bf");
    for (const x of [-160, -84, -8, 66]) b.box([16, 3, 3], [x + 6, 70, -109.5], C.metal);
    b.box([306, 7, 62], [-45, 91.5, -139], "#3a4048");
    // 알코올램프 · 삼발이 · 비커 (불이 나는 자리)
    b.cyl(7.5, 9, [-90, 99.5, -140], C.glass, { seg: 10 });
    b.cyl(2.5, 4, [-90, 106, -140], C.metal, { seg: 6 });
    for (let k = 0; k < 3; k++) b.cyl(1.1, 24, [-90 + Math.cos(k * 2.09) * 11, 107, -140 + Math.sin(k * 2.09) * 11], C.dark, { seg: 5 });
    b.cyl(12.5, 1.6, [-90, 119.5, -140], C.dark, { seg: 12 });
    b.cyl(9, 13, [-90, 127, -140], "#d7eef7", { seg: 10 });
    // 현미경 · 플라스크 · 시험관 · 개수대
    b.box([16, 3, 20], [-166, 96.5, -138], C.dark);
    b.box([4, 26, 4], [-166, 110, -146], C.dark);
    b.cyl(3.2, 16, [-166, 116, -138], C.metal, { seg: 8, rot: [0.5, 0, 0] });
    b.cone(10, 18, [-34, 104, -146], "#7fd0a2", 10);
    b.cyl(2.6, 9, [-34, 116, -146], "#7fd0a2", { seg: 8 });
    b.cone(9, 16, [-8, 103, -134], C.sky, 10);
    b.cyl(2.4, 8, [-8, 114, -134], C.sky, { seg: 8 });
    b.box([36, 9, 10], [32, 99.5, -146], C.woodMid);
    [C.pink, C.yellow, "#7fd0a2", C.sky].forEach((hex, k) => b.cyl(2.2, 18, [19 + k * 8.6, 110, -146], hex, { seg: 6 }));
    b.box([52, 3, 36], [78, 95.4, -140], "#d5dbe1");
    b.box([42, 2, 26], [78, 96, -140], "#8f9aa5");
    b.cyl(2, 22, [78, 106, -160], C.metal, { seg: 6 });
    b.box([3, 3, 16], [78, 116, -153], C.metal);
    // 주기율표 · 선반
    b.box([128, 70, 2], [52, 158, -168.4], C.white);
    const cells = [C.yellow, C.sky, C.pink, "#7fd0a2", C.orange];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) {
      if (j === 0 && i > 0 && i < 9) continue;
      b.box([9.4, 12, 1], [-0.5 + i * 11.6, 177 - j * 14, -167.2], cells[i < 2 ? 0 : i < 6 ? 1 + (j % 2) : i < 9 ? 3 : 4]);
    }
    b.box([62, 4, 16], [-160, 150, -160], C.woodMid);
    b.cyl(6, 18, [-178, 161, -160], "#a8703f", { seg: 8 });
    b.cyl(6, 14, [-160, 159, -160], C.sky, { seg: 8 });
    b.cyl(6, 20, [-142, 162, -160], "#7fd0a2", { seg: 8 });
    // 약품장
    b.box([76, 186, 48], [160, 97, -144], "#d9b98a");
    for (const sx of [-1, 1]) b.box([32, 108, 2], [160 + sx * 17, 128, -119.4], C.glass);
    for (const sx of [-1, 1]) b.box([32, 52, 1.4], [160 + sx * 17, 38, -119.6], "#c9a878");
    b.box([70, 3, 2.6], [160, 112, -119.2], "#c9a878");
    // 모둠 책상
    table(b, -75, 72, 112, 62, "#ebe5d5");
    table(b, 105, 72, 112, 62, "#ebe5d5");
    stool(b, -75, 122, C.sky);
    stool(b, 105, 122, C.yellow);
    stool(b, -108, 22, C.pink);
    stool(b, 72, 22, C.green);
    b.box([24, 3, 17], [-92, 78, 74], C.sky, [0, 0.4, 0]);
    b.cyl(7, 11, [118, 82, 66], "#d7eef7", { seg: 10 });
    beam(b);
  });

  // 교실
  b.shift(770, 0, ROOM_Z, () => {
    b.box([500, 4, 340], [0, 2, 0], C.classFloor);
    b.box([494, 259, 2], [3, 131.5, -169], C.classWall);
    b.box([494, 10, 3], [3, 9, -168], C.woodMid);
    // 칠판
    b.box([272, 120, 4], [-30, 152, -167], C.woodMid);
    b.box([258, 106, 5], [-30, 152, -166.8], C.board);
    b.box([258, 5, 9], [-30, 95, -163], C.woodMid);
    b.box([64, 3, 5.6], [-110, 180, -166.6], C.white);
    b.box([44, 3, 5.6], [-120, 166, -166.6], C.white);
    b.box([52, 3, 5.6], [-116, 152, -166.6], C.yellow);
    b.box([34, 3, 5.6], [30, 176, -166.6], C.white, [0, 0, 0.5]);
    b.box([34, 3, 5.6], [56, 176, -166.6], C.white, [0, 0, -0.5]);
    b.box([52, 3, 5.6], [43, 161, -166.6], C.white);
    b.box([12, 3, 4], [-60, 99, -162], C.white);
    b.box([10, 3, 4], [-40, 99, -162], C.pink);
    // 시계 · 게시판 · 사물함
    b.cyl(19, 2, [150, 226, -167], C.dark, { seg: 20, rot: [Math.PI / 2, 0, 0] });
    b.cyl(16.5, 2.6, [150, 226, -166.8], C.white, { seg: 20, rot: [Math.PI / 2, 0, 0] });
    b.box([2, 11, 1], [150, 231, -165.2], C.dark);
    b.box([9, 2, 1], [154, 226, -165.2], C.dark);
    b.box([86, 72, 3], [186, 158, -167.4], "#d9a877");
    [[-24, 14, C.yellow], [0, 16, C.white], [24, 12, C.pink], [-22, -16, C.sky], [4, -14, "#7fd0a2"], [26, -17, C.white]].forEach(([x, y, hex]) => b.box([19, 23, 3.6], [186 + (x as number), 158 + (y as number), -167.2], hex as string));
    b.box([62, 112, 34], [216, 58, -150], C.woodMid);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) b.box([25, 30, 2], [202 + i * 28, 22 + j * 36, -132.4], [C.sky, C.yellow, C.pink, "#7fd0a2", C.orange, C.red][i * 3 + j]);
    // 교탁
    b.box([112, 5, 56], [-176, 78, -52], C.woodMid);
    b.box([106, 60, 3], [-176, 46, -26], C.wood);
    for (const sx of [-1, 1]) b.box([4, 76, 52], [-176 + sx * 53, 38, -52], C.wood);
    b.box([26, 4, 18], [-190, 82.5, -50], C.red, [0, -0.2, 0]);
    // 책상 · 의자
    for (const z of [10, 96]) for (const x of [-130, 0, 130]) {
      b.box([62, 4, 44], [x, 68, z], "#e3c08e");
      for (const sx of [-1, 1]) b.box([3, 66, 38], [x + sx * 28, 33, z], C.metal);
      b.box([54, 12, 3], [x, 58, z - 18], C.metal);
      b.box([36, 4, 34], [x, 42, z + 42], "#6fa5c9");
      b.box([36, 30, 3], [x, 64, z + 58], "#6fa5c9");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box([3, 40, 3], [x + sx * 15, 20, z + 42 + sz * 14], C.metal);
    }
  });
}

function yards(b: Builder) {
  const [mx, mz] = MEET;
  // 두 건물 사이: 울타리 · 덤불 · 나무
  for (let k = 0; k < 10; k++) b.box([9, 62, 4], [-99 + k * 22, 31, -160], C.white);
  for (const y of [20, 46]) b.box([212, 6, 3], [0, y, -162], C.white);
  for (const x of [-84, -30, 26, 82]) b.bush([x, 0, -216], 1.05, "#5aa457");
  b.tree([0, 0, -440], 1.55);
  // 모이는 곳
  b.cyl(108, 2, [mx, 1, mz], "#f6ecd0", { seg: 40 });
  b.ring(96, 106, [mx, 2.3, mz], C.green);
  for (const sx of [-1, 1]) b.cyl(3.2, 222, [mx + sx * 50, 111, -22], C.metal, { seg: 8 });
  b.box([116, 68, 4], [mx, 248, -22], "#2f9e58");
  b.box([122, 4, 6], [mx, 284, -22], C.white);

  // 운동장
  b.box([1010, 1, 444], [585, 0.5, 226], PAL.sand);
  b.ring(86, 93, [640, 1.4, 240], C.white);
  b.box([6, 0.5, 400], [640, 1.2, 240], C.white);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(3.2, 156, [968 + sx * 46, 78, 150 + sz * 46], C.blue, { seg: 8 });
  [52, 104, 152].forEach((y, k) => {
    const hex = [C.yellow, C.red, C.blue][k];
    for (const s of [-1, 1]) { b.box([96, 4.5, 4.5], [968, y, 150 + s * 46], hex); b.box([4.5, 4.5, 96], [968 + s * 46, y, 150], hex); }
  });
  b.box([4.5, 4.5, 96], [968, 152, 150], C.yellow);
  b.cyl(3.6, 430, [1072, 215, 44], C.metal, { seg: 8 });
  b.ball(7, [1072, 434, 44], C.yellow);
  b.box([76, 48, 2], [1112, 400, 44], C.green);
  b.cyl(13, 2.6, [1112, 400, 44], C.white, { seg: 16, rot: [Math.PI / 2, 0, 0] });
  // 학교 담 · 교문
  b.box([440, 46, 14], [310, 23, 441], "#e7dcc6");
  b.box([380, 46, 14], [900, 23, 441], "#e7dcc6");
  b.box([440, 6, 18], [310, 48, 441], PAL.curb);
  b.box([380, 6, 18], [900, 48, 441], PAL.curb);
  for (const x of [548, 692]) { b.box([36, 132, 36], [x, 66, 441], "#d9d3c7"); b.box([44, 10, 44], [x, 137, 441], C.blue); }

  // 집 마당: 디딤돌 · 꽃밭 · 울타리 · 개집 · 우체통
  [[-318, 44], [-300, 112], [-330, 182], [-306, 252], [-326, 322], [-312, 394]].forEach(([x, z]) => b.cyl(25, 2, [x, 1, z], "#e7dcc6", { seg: 9 }));
  b.box([170, 9, 38], [-810, 4.5, 34], "#8f6238");
  for (let k = 0; k < 6; k++) {
    const x = -880 + k * 28;
    b.blob(9, [x, 14, 34 + (k % 2 ? 6 : -6)], "#5fae5a");
    b.ball(6.5, [x + 4, 24, 34 + (k % 2 ? 6 : -6)], [C.pink, C.yellow, C.white, C.red][k % 4]);
  }
  for (const [x0, x1] of [[-900, -410], [-230, -112]] as const) {
    for (let x = x0 + 8; x <= x1 - 4; x += 36) b.box([9, 56, 4], [x, 28, 440], C.white);
    for (const y of [18, 42]) b.box([x1 - x0, 6, 3], [(x0 + x1) / 2, y, 438], C.white);
  }
  b.box([52, 40, 62], [-640, 20, 330], "#d9a877");
  b.shift(0, 0, 330, () => b.wallX([[-38, 38], [38, 38], [0, 68]], -640, 62, PAL.roof));
  b.box([22, 26, 2], [-640, 15, 361.5], C.dark);
  b.cyl(2.6, 96, [-470, 48, 424], C.metal, { seg: 6 });
  b.box([30, 22, 20], [-470, 104, 424], C.red);
}

function road(b: Builder) {
  b.box([5600, 8, 70], [0, 4, 485], PAL.path);
  b.box([5600, 10, 10], [0, 5, 523], PAL.curb);
  for (let x = -2660; x <= 2660; x += 280) b.box([2, 8.3, 70], [x, 4, 485], "#d3c7ae");
  b.box([5600, 1, 322], [0, 0.5, 681], PAL.asphalt);
  for (let x = -2700; x <= 2700; x += 200) b.box([92, 0.6, 9], [x, 1.2, 682], PAL.line);
  for (const z of [536, 828]) b.box([5600, 0.5, 6], [0, 1.2, z], PAL.line);
  for (let k = 0; k < 4; k++) b.box([30, 0.6, 250], [551 + k * 46, 1.25, 682], PAL.line);
  b.box([5600, 8, 70], [0, 4, 877], PAL.path);
  b.box([5600, 10, 10], [0, 5, 839], PAL.curb);
  // 가로등 · 소화전 · 표지판
  for (const x of [-1500, 1500]) {
    b.cyl(7, 20, [x, 18, 892], C.dark, { seg: 8 });
    b.cyl(3.6, 300, [x, 158, 892], C.dark, { seg: 8 });
    b.box([8, 7, 66], [x, 306, 864], C.dark);
    b.box([20, 7, 34], [x, 300, 842], "#fff3cf");
  }
  b.cyl(9, 36, [-150, 26, 474], C.red, { seg: 10 });
  b.ball(9, [-150, 44, 474], C.red);
  b.cyl(4, 26, [-150, 32, 474], "#b8502f", { seg: 8, rot: [0, 0, Math.PI / 2] });
  b.cyl(2.6, 200, [430, 108, 474], C.metal, { seg: 6 });
  b.box([46, 46, 3], [430, 210, 475], C.yellow, [0, 0, Math.PI / 4]);
  b.box([30, 30, 3.6], [430, 210, 475.2], C.white, [0, 0, Math.PI / 4]);
}

function backdrop(b: Builder) {
  const trees: [number, number, number, "round" | "pine"][] = [
    [-1010, -400, 1.45, "round"], [-840, -520, 1.65, "pine"], [-640, -570, 1.5, "round"], [-440, -548, 1.7, "pine"], [-250, -520, 1.45, "round"],
    [-150, -700, 1.6, "pine"], [150, -760, 1.5, "round"], [-1160, -180, 1.5, "round"], [-1270, 80, 1.3, "pine"], [-1090, 190, 1.15, "round"],
    [-1380, -470, 1.75, "pine"], [-1560, -160, 1.5, "round"], [1190, -300, 1.5, "round"], [1310, -70, 1.3, "pine"], [1230, 230, 1.2, "round"],
    [1400, -540, 1.75, "pine"], [1560, -220, 1.5, "round"], [380, -800, 1.7, "pine"], [760, -820, 1.6, "round"], [1040, -790, 1.8, "pine"],
    [-1800, 300, 1.4, "round"], [1820, 260, 1.4, "pine"],
  ];
  trees.forEach(([x, z, s, kind]) => b.tree([x, 0, z], s, kind));
  for (let k = 0; k < 9; k++) b.tree([-1900 + k * 470, 0, 1010 + (k % 2) * 60], 1.2 + (k % 3) * 0.15, k % 2 ? "pine" : "round");
  [[-960, 60, 1], [-1000, 330, 0.9], [1150, 60, 1.1], [1130, 380, 0.9], [-560, 950, 1], [240, 960, 1.1], [980, 955, 0.9]].forEach(([x, z, s]) => b.bush([x, 0, z], s));
  // 먼 집들 · 길 건너 집들
  miniHouse(b, -1650, -820, 340, 260, 230, "#f6dfb9", "#4f7fb3");
  miniHouse(b, -1180, -1180, 380, 280, 250, "#f3ead9", "#d2603f");
  miniHouse(b, -520, -1320, 360, 260, 240, "#f7d9c4", "#8f6238");
  miniHouse(b, 1680, -900, 360, 280, 240, "#e4edf4", "#d2603f");
  miniHouse(b, 1250, -1350, 400, 280, 260, "#f6dfb9", "#4caf6a");
  miniHouse(b, -1250, 1320, 420, 300, 250, "#f3ead9", "#4f7fb3");
  miniHouse(b, -380, 1380, 380, 280, 240, "#f7d9c4", "#d2603f");
  miniHouse(b, 640, 1340, 460, 300, 270, "#e4edf4", "#8f6238");
  miniHouse(b, 1560, 1300, 380, 280, 240, "#f6dfb9", "#d2603f");
  // 언덕
  b.ball(1000, [-1700, -260, -2900], "#86bd6a", [1.7, 0.55, 1]);
  b.ball(1200, [1000, -300, -3300], "#7fb866", [1.8, 0.55, 1]);
  b.ball(900, [3000, -240, -2500], "#8cc370", [1.6, 0.5, 1]);
}

export function Town() {
  const geo = useMemo(() => {
    const b = new Builder();
    house(b);
    school(b);
    yards(b);
    road(b);
    backdrop(b);
    return b.done();
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const sign: V3 = [570, 505, -336.6];
  return (
    <>
      <Ground r={3400} />
      <mesh geometry={geo} material={bakedMat()} castShadow receiveShadow raycast={() => null} />
      <Label text="새싹초등학교" w={300} h={48} at={sign} bg="#fbf9f4" fg="#2c4770" />
      <Label text="과학실" w={88} h={26} at={[SITES.school.x, 306, -339]} bg="#fbf9f4" fg="#2c4770" />
      <Label text="교실" w={70} h={26} at={[770, 306, -339]} bg="#fbf9f4" fg="#2c4770" />
      <Label text="모이는 곳" w={108} h={60} at={[MEET[0], 248, -19.6]} bg="#2f9e58" fg="#ffffff" />
      <Cloud at={[-900, 1250, -2300]} s={3.4} drift={9} />
      <Cloud at={[500, 1420, -2700]} s={4.2} drift={6} />
      <Cloud at={[1500, 1150, -2100]} s={2.8} drift={11} />
      <Cloud at={[-200, 1650, -3200]} s={5} drift={5} />
    </>
  );
}
