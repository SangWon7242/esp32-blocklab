# 화면 속 보드의 OLED (SSD1306, 128x64). 글자와 게임용 사각형을 옮긴다 — 한 줄은 8점, 한 글자도 8점.
import _pysim as _h


class SSD1306:
    def __init__(self, width, height, external_vcc=False):
        self.width = width
        self.height = height
        self._cols = max(1, width // 8)
        self._rows = max(1, height // 8)
        self._grid = {}
        self._rects = []

    def fill(self, c):
        self._grid = {}
        self._rects = []

    def fill_rect(self, x, y, w, h, c):
        if c and len(self._rects) <= 20:
            self._rects.append((int(x), int(y), int(w), int(h)))

    def text(self, s, x, y, c=1):
        row = int(y) // 8
        col = int(x) // 8
        if row < 0 or row >= self._rows:
            return
        for ch in str(s):
            if 0 <= col < self._cols:
                self._grid[(row, col)] = ch if c else " "
            col += 1

    def show(self):
        lines = []
        for r in range(self._rows):
            line = "".join(self._grid.get((r, k), " ") for k in range(self._cols))
            lines.append(line.rstrip())
        while lines and not lines[-1]:
            lines.pop()
        _h.oled(_bw_game(self._rects, "\n".join(lines)))

    def pixel(self, x, y, c=None):
        return 0

    def scroll(self, dx, dy):
        rows = dy // 8
        cols = dx // 8
        self._grid = dict(((r + rows, k + cols), ch) for (r, k), ch in self._grid.items())

    def _skip(self, *a, **kw):
        pass

    hline = vline = line = rect = ellipse = poly = blit = _skip
    contrast = invert = rotate = poweron = init_display = write_cmd = write_data = _skip

    def poweroff(self):
        _h.oled("")


class SSD1306_I2C(SSD1306):
    def __init__(self, width, height, i2c, addr=0x3C, external_vcc=False):
        self.i2c = i2c
        self.addr = addr
        super().__init__(width, height, external_vcc)


class SSD1306_SPI(SSD1306):
    def __init__(self, width, height, spi, dc, res, cs, external_vcc=False):
        super().__init__(width, height, external_vcc)
