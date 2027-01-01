# 두 수업의 사각형을 예시 시뮬레이터와 같은 칸으로 옮긴다.
# 점수, 판정, 이동은 학생 코드가 결정한다. 전송 길이는 60자 이내다.
def _bw_game(rects, text):
    if not rects or len(rects) > 20:
        return text
    if not text and all(w == 25 and h == 12 and 0 <= x <= 100 and 0 <= y <= 48
                        and x % 25 == 0 and y % 12 == 0 for x, y, w, h in rects):
        grid = [['.'] * 5 for _ in range(5)]
        for x, y, w, h in rects[:-1]:
            grid[y // 12][x // 25] = '#'
        x, y = rects[-1][:2]
        if y != 48:
            return text
        grid[4][x // 25] = 'X' if grid[4][x // 25] == '#' else '@'
        return '\n'.join(' '.join(row) for row in grid)
    hero = None
    road = ['_'] * 16
    for x, y, w, h in rects:
        if w == 8 and h == 8 and y == 48 and x % 8 == 0 and 0 <= x < 128:
            road[x // 8] = '#'
        elif w == 8 and h in (12, 16) and x == 8 and y in (24, 32, 40):
            hero = y
        elif w != 3 or h != 4:
            return text
    if hero is None or (text and not text.strip().startswith('SCORE ')):
        return text
    if hero == 40:
        road[1] = '@'
    return '\n'.join([text.strip()[:16], '', ' @' if hero == 24 else '',
                      ' @' if hero == 32 else '', ''.join(road)])
