# 블록랩 화면 속 보드의 속 일 (학생 코드가 직접 쓰지 않는다).
# 바꿔 쓴 코드가 줄마다 `__pysim__.s() and await __pysim__.w()` 를 부른다:
#   s() 는 줄 수를 세다가, 쉬었거나(d) 줄이 꽤 지났으면 바깥(화면)에 물어 "기다려야 하나" 를 돌려준다
#   w() 는 화면 속 시간이 코드 시간을 따라올 때까지 기다린다 (그동안 센서 값도 새로 받는다)
import _pysim as _h

n = 0
d = True


def s():
    global n, d
    n += 1
    if d or n >= 40:
        k = n
        n = 0
        d = False
        return _h.due(k)
    return False


w = _h.wait


def watch(key):
    global d
    _h.watch(key)
    d = True


def get(key, default):
    v = _h.get(key)
    if v is None:
        watch(key)
        return default
    return v


def slept(sec):
    global d
    _h.sleep(sec)
    d = True
