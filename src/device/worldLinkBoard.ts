import gamePy from "../pysim/py/oled_game.py?raw";
import { WORLD_LINK_FULL_EVERY, WORLD_LINK_TICK_MS } from "./worldLink";

/*
 * 보드에 보내는 코드 (MicroPython): 관찰자를 놓는 준비 코드와, 실행이 끝난 뒤의 정리 코드.
 * 규약(줄 모양 · 거르개 · 듣는 쪽)은 worldLink.ts 에 있다. 이 파일은 글자가 많아, 실제 보드에서 월드와 이어 실행할 때만 받아 온다.
 *
 * 준비 코드의 차례 (가운데에서 멈추거나 실패해도 보드가 반쯤 바뀐 채 남지 않게):
 *   1. 장부와 함수만 만든다 — 아직 아무것도 바꾸지 않는다. 되돌리기(_bw_off) · 안전 상태(_bw_safe)가 가장 먼저다
 *   2. 한 묶음(try)으로 machine 대리를 놓고 타이머를 켠 뒤 `BW-READY|세션` 을 찍는다.
 *      어디서든 실패하면 되돌리고 `BW-FAIL|세션` 을 찍는다 (브라우저는 이 답을 보고 이어졌는지 정한다)
 *
 * 알아 둘 한계 (docs/world/teacher-guide.md 의 「아직 확인하지 못한 것」 에도 적는다):
 *   - Timer(3) 을 쓴다. ESP32(WROOM · DevKit · ESP32 Plus)의 타이머 0~3 기준이다. 타이머가 둘뿐인 칩(C3)은 대상이 아니다.
 *     학생 코드에 `Timer(3)` 이 글자로 보이면 관찰자를 붙이지 않는다. 별칭 · 변수로 같은 타이머를 만들면(`T = Timer; T(n)`)
 *     그 순간 관찰자가 타이머를 내준다 — 학생 코드는 그대로 돌고, 월드에는 값이 끊긴 것으로 보인다 (장부는 남아 비상 정지는 된다).
 *   - 정리 코드와 장부는 학생 코드와 같은 인터프리터에 있다. 학생 코드가 `_bw_…` 이름을 일부러 바꾸면 비상 정지의 답도 믿을 수 없다 —
 *     이 답은 수업 안내용이고 안전 장치가 아니다. 가장 확실한 것은 전원을 끊는 것이다.
 *   - 핀의 방향은 `Pin(13, Pin.OUT)` 처럼 만들 때 적은 것으로 안다. 만든 뒤 init() 으로 바꾼 방향은 모른다 (입력으로 보인다).
 *     비상 정지는 방향과 상관없이 장부의 모든 핀을 입력으로 돌리므로 그 핀도 꺼진다.
 *   - `Pin` 은 진짜 Pin 객체를 돌려주는 대리라 `isinstance(p, Pin)` 은 쓸 수 없다.
 *   - ADC · 터치 값은 관찰자가 따로 다시 읽는다. 학생 코드가 조건문에서 본 바로 그 순간의 값과 조금 다를 수 있다.
 */

export type PrologueResult =
  | { code: string; reason?: undefined }
  /** 이 코드에는 관찰자를 붙일 수 없다 (이유는 학생에게 보여 줄 한 줄) */
  | { code: null; reason: string };

/**
 * 보드에 보낼 준비 코드. code 는 학생 코드 — 읽기만 한다 (어떤 모듈을 쓰는지 보고 필요한 대리만 넣는다).
 * `from machine import *` 는 대리로 받을 수 없어 관찰자를 붙이지 않는다.
 */
export function worldPrologue(session: string, code: string): PrologueResult {
  if (/^\s*from\s+machine\s+import\s+\*/m.test(code)) {
    return { code: null, reason: "「from machine import *」 를 쓰는 코드는 월드가 값을 받아 볼 수 없어요. 「from machine import Pin, PWM」 처럼 이름을 적어 주세요." };
  }
  if (/\bTimer\s*\(\s*3\s*[,)]/.test(code)) {
    return { code: null, reason: "이 코드는 Timer(3) 을 써요. 월드가 값을 받는 데 쓰는 타이머와 겹쳐서 연동을 껐어요." };
  }
  const id = session.replace(/[^a-z0-9]/g, "");
  const uses = (name: string) => new RegExp(`\\b${name}\\b`).test(code);
  const lines = [
    "import sys as _bws, builtins as _bwb",
    "try:",
    "    _bw_off()",
    "except Exception:",
    "    pass",
    "import machine as _bwm, time as _bwt",
    `_BW_S = '${id}'`,
    "_bw_p = {}", // 핀 → [객체, 0 입력 · 1 출력 · 2 다른 것이 쓰는 핀]
    "_bw_w = {}", // 핀 → PWM
    "_bw_a = {}", // 핀 → ADC
    "_bw_c = {}", // 핀 → TouchPad
    "_bw_i = {}", // id(핀 객체) → 핀
    "_bw_e = {}", // 메아리 핀 → [µs, 잰 때, 아직 안 보냈는지]
    "_bw_d = {}", // 핀 → DHT
    "_bw_n = {}", // 핀 → NeoPixel
    "_bw_x = [None, 0]", // OLED 글 · 새 글인지
    "_bw_g = []", // 자이로 센서 모듈 (마지막에 만든 것 하나)
    "_bw_l = {}", // 지난번에 보낸 값
    "_bw_q = [0, 0, 0, 0]", // 차례 · 틱 · 닫았는지 (닫은 뒤에는 타이머가 늦게 부른 것을 받지 않는다) · 장부에 적지 못한 횟수
    "_bw_t = None",
    "_bw_u = {}", // 학생 코드가 만든 타이머: 타이머 번호 → 마지막으로 만든 객체 (비상 정지 때 끈다 — 콜백이 출력을 다시 켜지 않게)
    "_bw_r = []", // 되돌릴 모듈
    // 되돌리기: 타이머를 끄고, 바꿔 둔 모듈을 제자리에 두고, 장부를 비운다 (객체를 붙잡고 있지 않게)
    "def _bw_off():",
    "    try:",
    "        _bw_t.deinit()",
    "    except Exception:",
    "        pass",
    "    for n, r in _bw_r:",
    "        _bws.modules[n] = r",
    "    _bw_r.clear()",
    "    _bw_g.clear()",
    "    for d in (_bw_p, _bw_w, _bw_a, _bw_c, _bw_i, _bw_e, _bw_d, _bw_n, _bw_l, _bw_u):",
    "        d.clear()",
    // 비상 정지 뒤의 안전 상태: 네오픽셀을 끄고, PWM 을 끄고(서보 · 모터 · 부저 신호가 멈춘다),
    // 장부의 모든 핀을 당김 없는 입력으로 돌린다 (만든 뒤 방향을 바꾼 핀도 빠지지 않게 — 릴레이가 어느 쪽에 켜지든 신호가 놓인다).
    // 돌려주는 것: (끈 핀 수, 끄지 못한 핀들 — 네오픽셀 끄기 · PWM 끄기 · 입력으로 돌리기 가운데 하나라도 실패한 핀).
    // 신호를 끈 것이지, 모터 · 릴레이가 실제로 멈췄는지는 보드도 모른다.
    // 가장 먼저 학생 코드의 타이머를 끈다: 멈춘 뒤에도 타이머 콜백은 살아 있어, 그대로 두면 끈 출력을 다시 켠다.
    "def _bw_safe():",
    "    for t in list(_bw_u.values()):",
    "        try:",
    "            t.deinit()",
    "        except Exception:",
    "            pass",
    "    bad = {}",
    "    for n in list(_bw_n):",
    "        try:",
    "            _bw_n[n].fill((0, 0, 0))",
    "            _bw_n[n].write()",
    "        except Exception:",
    "            bad[n] = 1",
    "    for n in list(_bw_w):",
    "        try:",
    "            _bw_w[n].deinit()",
    "        except Exception:",
    "            bad[n] = 1",
    "    ok = 0",
    "    for n in sorted(set(list(_bw_p) + list(_bw_w) + list(_bw_n))):",
    "        try:",
    // 붙잡아 둔 핀(hold=True)은 풀어야 방향이 바뀐다. hold 를 모르는 펌웨어는 그냥 입력으로 돌린다
    "            try:",
    "                _bwm.Pin(n, _bwm.Pin.IN, None, hold=False)",
    "            except TypeError:",
    "                _bwm.Pin(n, _bwm.Pin.IN, None)",
    "            if n not in bad:",
    "                ok += 1",
    "        except Exception:",
    "            bad[n] = 1",
    "    _bw_w.clear()",
    "    return ok, sorted(bad)",
    "def _bw_no(p):",
    "    if isinstance(p, _bwb.int):",
    "        return p",
    "    return _bw_i.get(id(p), -1)",
    "def _bw_use(n):",
    "    if n in _bw_p:",
    "        _bw_p[n][1] = 2",
    "def _bw_pin(o, a, k):",
    "    n = a[0] if a else k.get('id')",
    "    if not isinstance(n, _bwb.int):",
    "        return",
    "    m = a[1] if len(a) > 1 else k.get('mode', -1)",
    "    _bw_i[id(o)] = n",
    "    c = _bw_p.get(n)",
    "    P = _bwm.Pin",
    "    if m == P.OUT or m == getattr(P, 'OPEN_DRAIN', -9):",
    "        d = 1",
    "    elif m == P.IN:",
    "        d = 0",
    "    else:",
    "        d = c[1] if c else 0",
    // 방향을 적어 다시 만든 핀은 이제 PWM 이 아니다 (끈 PWM 이 장부에 남아 「꺼짐」 을 계속 보내지 않게)
    "    if m == P.OUT or m == P.IN or m == getattr(P, 'OPEN_DRAIN', -9):",
    "        _bw_w.pop(n, None)",
    // 쓰임새가 바뀐 핀은 지난번에 보낸 값을 잊는다 (1 → 서보 → 1 처럼 값이 같아도 다시 보내야 월드가 서보 명령을 지운다)
    "        for x in 'oip':",
    "            _bw_l.pop(x + str(n), None)",
    "    _bw_p[n] = [o, d]",
    "def _bw_pwm(o, a, k):",
    "    n = _bw_no(a[0] if a else k.get('dest'))",
    "    if n >= 0:",
    "        _bw_w[n] = o",
    "        _bw_use(n)",
    "        for x in 'oip':",
    "            _bw_l.pop(x + str(n), None)",
    "def _bw_adc(o, a, k):",
    "    n = _bw_no(a[0] if a else k.get('pin'))",
    "    if n >= 0:",
    "        _bw_a[n] = o",
    "        _bw_use(n)",
    "def _bw_tch(o, a, k):",
    "    n = _bw_no(a[0] if a else -1)",
    "    if n >= 0:",
    "        _bw_c[n] = o",
    "        _bw_use(n)",
    "def _bw_tp(p, l, t=1000000):",
    "    r = _bwm.time_pulse_us(p, l, t)",
    "    _bw_e[_bw_no(p)] = [r, _bwt.ticks_ms(), 1]",
    "    return r",
    // 학생 코드가 같은 타이머(3)를 만들면 관찰자의 타이머를 내준다 (학생 코드는 그대로 돈다. 월드에는 값이 끊긴다)
    "def _bw_tm(a, k):",
    "    global _bw_t",
    "    if (a[0] if a else k.get('id')) == 3 and _bw_t is not None:",
    "        try:",
    "            _bw_t.deinit()",
    "        except Exception:",
    "            pass",
    "        _bw_t = None",
    "def _bw_nop(o, a, k):",
    "    pass",
    // 같은 번호의 타이머를 여러 번 만들어도 한 칸만 쓴다 (칸이 다 차서 다른 타이머를 놓치지 않게). 번호 없는 타이머는 따로 센다
    "def _bw_tmr(o, a, k):",
    "    i = a[0] if a else k.get('id', -1)",
    "    if not isinstance(i, _bwb.int) or i < 0:",
    "        i = -1 - len(_bw_u)",
    "    if i in _bw_u or len(_bw_u) < 24:",
    "        _bw_u[i] = o",
    "    else:",
    "        _bw_q[3] += 1",
    "class _BwF:",
    "    def __init__(s, r, h, b=None):",
    "        s.r = r",
    "        s.h = h",
    "        s.b = b",
    "    def __call__(s, *a, **k):",
    "        if s.b:",
    "            try:",
    "                s.b(a, k)",
    "            except Exception:",
    "                pass",
    "        o = s.r(*a, **k)",
    "        try:",
    "            s.h(o, a, k)",
    "        except Exception:",
    "            _bw_q[3] += 1",
    "        return o",
    "    def __getattr__(s, n):",
    "        return getattr(s.r, n)",
    "class _BwM:",
    "    def __init__(s, r, d):",
    "        s.r = r",
    "        s.d = d",
    "    def __getattr__(s, n):",
    "        d = s.d",
    "        if n in d:",
    "            return d[n]",
    "        return getattr(s.r, n)",
    "def _bw_put(name, real, hooks):",
    "    d = {}",
    "    for n in hooks:",
    "        if hasattr(real, n):",
    "            h = hooks[n]",
    "            d[n] = h if n == 'time_pulse_us' else _BwF(getattr(real, n), _bw_tmr, _bw_tm) if n == 'Timer' else _BwF(getattr(real, n), h)",
    "    _bw_r.append((name, real))",
    "    _bws.modules[name] = _BwM(real, d)",
    "def _bw_esc(s):",
    "    o = ''",
    "    for b in s.encode():",
    "        if 48 <= b <= 57 or 65 <= b <= 90 or 97 <= b <= 122 or b == 32 or b == 46 or b == 45:",
    "            o += chr(b)",
    "        else:",
    "            o += '%%%02X' % b",
    "    return o",
    "def _bw_send(o):",
    "    q = _bw_q",
    "    h = '\\x1eBW|1|' + _BW_S + '|'",
    "    s = ''",
    "    for x in o:",
    "        if s and len(s) + len(x) > 180:",
    "            q[0] += 1",
    "            print(h + str(q[0]) + '|' + str(_bwt.ticks_ms()) + '|' + s)",
    "            s = ''",
    "        s = s + ';' + x if s else x",
    "    q[0] += 1",
    "    print(h + str(q[0]) + '|' + str(_bwt.ticks_ms()) + '|' + s)",
    // 한 번 보기. 장치 하나가 읽다 오류를 내도 나머지는 보낸다 (그 장치만 건너뛴다)
    "def _bw_tick(t):",
    "    try:",
    "        q = _bw_q",
    "        if q[2] and t != 0:",
    "            return",
    "        q[1] += 1",
    `        full = q[1] % ${WORLD_LINK_FULL_EVERY} == 0`,
    "        L = _bw_l",
    "        o = []",
    "        for n in _bw_p:",
    "            e = _bw_p[n]",
    "            if e[1] > 1:",
    "                continue",
    "            try:",
    "                v = e[0].value()",
    "            except Exception:",
    "                continue",
    "            k = ('o' if e[1] else 'i') + str(n)",
    "            if full or L.get(k) != v:",
    "                L[k] = v",
    "                o.append(k + '=' + str(v))",
    "        for n in _bw_w:",
    "            k = 'p' + str(n)",
    "            try:",
    "                v = str(_bw_w[n].freq()) + ',' + str(_bw_w[n].duty_u16())",
    "            except Exception:",
    "                v = 'x'",
    "            if full or L.get(k) != v:",
    "                L[k] = v",
    "                o.append(k + '=' + v)",
    "        for n in _bw_a:",
    "            k = 'a' + str(n)",
    "            try:",
    "                v = _bw_a[n].read_u16() >> 4",
    "            except Exception:",
    "                continue",
    "            if full or abs(L.get(k, -99) - v) > 12:",
    "                L[k] = v",
    "                o.append(k + '=' + str(v))",
    "        for n in _bw_c:",
    "            k = 'c' + str(n)",
    "            try:",
    "                v = _bw_c[n].read()",
    "            except Exception:",
    "                continue",
    "            if full or abs(L.get(k, -99) - v) > 8:",
    "                L[k] = v",
    "                o.append(k + '=' + str(v))",
    // 초음파: 새로 잰 값은 바로, 모두 보낼 때는 1초 안에 잰 값만 다시 보낸다 (오래된 거리를 지금 값처럼 보내지 않는다)
    "        if _bw_e:",
    "            w = _bwt.ticks_ms()",
    "            for n in _bw_e:",
    "                e = _bw_e[n]",
    "                if e[2] or (full and _bwt.ticks_diff(w, e[1]) < 1000):",
    "                    e[2] = 0",
    "                    o.append('u' + str(n) + '=' + str(e[0]))",
    "        for n in _bw_d:",
    "            k = 'h' + str(n)",
    "            try:",
    "                v = str(int(_bw_d[n].temperature())) + ',' + str(int(_bw_d[n].humidity()))",
    "            except Exception:",
    "                continue",
    "            if v != '0,0' and (full or L.get(k) != v):",
    "                L[k] = v",
    "                o.append(k + '=' + v)",
    "        for n in _bw_n:",
    "            k = 'n' + str(n)",
    "            try:",
    "                c = _bw_n[n][0]",
    "                v = str(c[0]) + ',' + str(c[1]) + ',' + str(c[2])",
    "            except Exception:",
    "                continue",
    "            if full or L.get(k) != v:",
    "                L[k] = v",
    "                o.append(k + '=' + v)",
    // 자이로: 센서를 따로 읽지 않는다 (타이머가 I2C 에 끼어들면 학생 코드의 읽기가 깨진다). 드라이버가 적어 둔 마지막 각도만 본다
    "        for g in _bw_g:",
    "            v = g.last",
    "            if v and (full or L.get('g') != v):",
    "                L['g'] = v",
    "                o.append('g=' + str(v[0]) + ',' + str(v[1]))",
    "        if _bw_x[1] or (full and _bw_x[0] is not None):",
    "            _bw_x[1] = 0",
    "            o.append('t=' + _bw_esc(_bw_x[0][:60]))",
    "        if o or full:",
    "            _bw_send(o)",
    "    except Exception:",
    "        pass",
    // 실행이 끝났을 때 한 번: 지금 값을 모두 보낸다 (0.1초보다 짧게 끝난 코드 · 끝나기 직전에 바꾼 출력도 보이게)
    // 타이머를 먼저 끄고 닫는다 — 정리하는 동안 타이머가 끼어들어 같은 장부를 건드리지 않게
    "def _bw_final():",
    "    try:",
    "        _bw_t.deinit()",
    "    except Exception:",
    "        pass",
    "    _bw_q[2] = 1",
    `    _bw_q[1] = ${WORLD_LINK_FULL_EVERY - 1}`,
    "    _bw_tick(0)",
  ];
  const optional: string[] = [];
  if (uses("dht")) optional.push(
    "    try:",
    "        import dht as _bwh",
    "        def _bw_dh(o, a, k):",
    "            n = _bw_no(a[0] if a else -1)",
    "            if n >= 0:",
    "                _bw_d[n] = o",
    "                _bw_use(n)",
    "        _bw_put('dht', _bwh, {'DHT11': _bw_dh, 'DHT22': _bw_dh})",
    "    except ImportError:",
    "        pass",
  );
  if (uses("neopixel")) optional.push(
    "    try:",
    "        import neopixel as _bwx",
    "        def _bw_np(o, a, k):",
    "            n = _bw_no(a[0] if a else -1)",
    "            if n >= 0:",
    "                _bw_n[n] = o",
    "                _bw_use(n)",
    "        _bw_put('neopixel', _bwx, {'NeoPixel': _bw_np})",
    "    except ImportError:",
    "        pass",
  );
  if (uses("mpu6050")) optional.push(
    "    try:",
    "        import mpu6050 as _bwg",
    "        def _bw_gy(o, a, k):",
    "            _bw_g[:] = [o]",
    "        _bw_put('mpu6050', _bwg, {'MPU6050': _bw_gy})",
    "    except ImportError:",
    "        pass",
  );
  if (uses("ssd1306")) optional.push(
    "    try:",
    "        import ssd1306 as _bwo",
    ...(code.includes("fill_rect") ? gamePy.split("\n").map(line => "        " + line) : []),
    "        def _bw_ol(o, a, k):",
    "            R = []",
    ...(code.includes("fill_rect") ? [
      "            if hasattr(o, 'fill_rect'):",
      "                r0 = o.fill_rect",
      "                def rect(x, y, w, h, c):",
      "                    r0(x, y, w, h, c)",
      "                    if c and len(R) <= 20:",
      "                        R.append((int(x), int(y), int(w), int(h)))",
      "                o.fill_rect = rect",
    ] : []),
    "            L = {}",
    "            t0 = o.text",
    "            f0 = o.fill",
    "            s0 = o.show",
    "            def text(s, x=0, y=0, c=1):",
    "                L[y] = str(s)",
    "                t0(s, x, y, c)",
    "            def fill(c):",
    "                L.clear()",
    "                R.clear()",
    "                f0(c)",
    "            def show():",
    "                msg = '\\n'.join([L[y] for y in sorted(L)])",
    code.includes("fill_rect") ? "                _bw_x[0] = _bw_game(R, msg)" : "                _bw_x[0] = msg",
    "                _bw_x[1] = 1",
    "                s0()",
    "            o.text = text",
    "            o.fill = fill",
    "            o.show = show",
    "        _bw_put('ssd1306', _bwo, {'SSD1306_I2C': _bw_ol})",
    "    except ImportError:",
    "        pass",
  );
  lines.push(
    // 여기서부터 보드를 바꾼다. 어디서든 실패하면 되돌리고 실패했다고 답한다
    "try:",
    "    _bw_put('machine', _bwm, {'Pin': _bw_pin, 'PWM': _bw_pwm, 'ADC': _bw_adc, 'TouchPad': _bw_tch, 'Timer': _bw_nop, 'time_pulse_us': _bw_tp})",
    ...optional,
    "    _bw_t = _bwm.Timer(3)",
    `    _bw_t.init(period=${WORLD_LINK_TICK_MS}, mode=_bwm.Timer.PERIODIC, callback=_bw_tick)`,
    `    print('\\x1eBW-READY|${id}')`,
    "except Exception:",
    "    try:",
    "        _bw_off()",
    "    except Exception:",
    "        pass",
    `    print('\\x1eBW-FAIL|${id}')`,
    "",
  );
  return { code: own(lines.join("\n")) };
}

/**
 * 관찰 코드는 학생 코드와 같은 이름 공간에서 돈다. 학생이 `id = 1` · `list = []` · `str = "…"` 처럼 내장 함수 이름을 변수로 쓰면
 * 관찰 코드의 `id(...)` 가 그 변수를 부르게 된다 (핀이 장부에 적히지 않아 비상 정지가 그 핀을 놓친다).
 * 그래서 관찰 코드가 부르는 내장 함수는 모두 builtins 모듈에서 바로 꺼내 쓴다.
 */
function own(code: string): string {
  // 앞 글자를 함께 잡는 식이라 `sorted(set(list(` 처럼 붙어 있는 것은 한 번에 하나씩 바뀐다 → 더 바뀌지 않을 때까지 돈다
  const call = /(^|[^\w.'])(id|isinstance|str|int|len|sorted|set|list|getattr|hasattr|abs|print|chr|type)\(/gm;
  for (let k = 0; k < 6; k += 1) {
    const next = code.replace(call, "$1_bwb.$2(");
    if (next === code) break;
    code = next;
  }
  // 예외 이름도 같다: 학생이 `Exception = 1` 을 써 두면 `except Exception:` 이 정리 도중에 터진다
  return code.replace(/\bexcept (Exception|[A-Z]\w*Error)\b/g, "except _bwb.$1");
}

/*
 * 실행이 끝난 뒤의 정리. 세 걸음으로 나눠 보낸다 — 사이사이에 비상 정지를 늦게 눌렀는지 다시 볼 수 있게:
 *   worldFinal  마지막 값을 한 번 보낸다 (타이머는 여기서 꺼진다)
 *   worldSafe   출력을 안전 상태로 돌리고 답한다 (비상 정지였을 때만)
 *   worldOff    관찰자를 치우고(타이머 · machine 대리 · 장부) 치웠다고 답한다
 * 준비 코드를 실행한 적이 없거나 반쯤 실행됐어도 오류가 나지 않는다.
 */

/** 마지막 값 한 번 */
export function worldFinal(): string {
  return own(["import builtins as _bwb", "try:", "    _bw_final()", "except Exception:", "    pass", ""].join("\n"));
}

/**
 * 출력을 안전 상태로. token: 답에 실을 번호 — 학생 실행이 끝난 뒤에 새로 만든 것이라야 한다 (실행 중에 찍은 글로 흉내 낼 수 없게).
 * 답: `\x1eBW-SAFE|번호|끈 핀 수|끄지 못한 핀(쉼표) 또는 -`. 관찰자가 없었으면 핀 수 자리에 x.
 */
export function worldSafe(token: string): string {
  const t = token.replace(/[^a-z0-9]/g, "");
  // 끄지 못한 핀 자리의 `?` 는 「장부에 적지 못한 핀이 있다」 는 뜻이다 (관찰 코드가 놓친 핀은 끄지 못했을 수 있다)
  return own([
    "import builtins as _bwb",
    "try:",
    "    _bw_z = _bw_safe()",
    `    print('\\x1eBW-SAFE|${t}|' + str(_bw_z[0]) + '|' + (','.join([str(x) for x in _bw_z[1]] + (['?'] if _bw_q[3] else [])) or '-'))`,
    "except Exception:",
    `    print('\\x1eBW-SAFE|${t}|x|-')`,
    "",
  ].join("\n"));
}

/**
 * 관찰자를 치운다. _bw_off 가 없거나 바뀌었어도 machine 대리와 타이머는 따로 한 번 더 되돌린다 (다음 실행이 대리를 진짜로 알고 쓰지 않게).
 * 답: 대리가 하나도 남지 않았으면 `\x1eBW-READY|번호`. 답이 없으면 다음 실행 전에 한 번 더 보낸다.
 */
export function worldOff(token: string): string {
  const t = token.replace(/[^a-z0-9]/g, "");
  return own([
    "import sys as _bws, builtins as _bwb",
    "try:",
    "    _bw_off()",
    "except Exception:",
    "    pass",
    "try:",
    "    _bw_t.deinit()",
    "except Exception:",
    "    pass",
    "_bw_k = 1",
    "for _bw_j in ('machine', 'dht', 'neopixel', 'ssd1306', 'mpu6050'):",
    "    _bw_m = _bws.modules.get(_bw_j)",
    "    if type(_bw_m).__name__ == '_BwM':",
    "        try:",
    "            _bws.modules[_bw_j] = _bw_m.r",
    "        except Exception:",
    "            _bw_k = 0",
    "if _bw_k:",
    `    print('\\x1eBW-READY|${t}')`,
    "",
  ].join("\n"));
}

/** 한 번에 보내는 정리 (시험 · 붙이지 못했을 때): 마지막 값 → (번호가 있으면) 안전 상태 → 치우기 */
export function worldCleanup(safeToken: string | null, offToken = "off"): string {
  return worldFinal() + (safeToken ? worldSafe(safeToken) : "") + worldOff(offToken);
}
