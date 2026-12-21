secret = 132
tries = 0
seconds = 0
for a in range(1, 4):
    for b in range(1, 4):
        for c in range(1, 4):
            tries = tries + 1
            seconds = seconds + 3
            if a * 100 + b * 10 + c == secret:
                print(tries, seconds)
            elif tries % 3 == 0:
                seconds = seconds + 10
print(tries)
