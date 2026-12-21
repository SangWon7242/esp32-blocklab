results = [1, 1, 0, 1, 1, 1, 1, 0, 1, 1]  # 음표 10개: 맞힘 1, 놓침 0
score = 0
combo = 0
best = 0
for r in results:
    if r == 1:
        score = score + 1
        combo = combo + 1
        if combo > best:
            best = combo
    else:
        combo = 0
print("SCORE " + str(score))
print("BEST " + str(best))
print(str(score * 100 // len(results)) + " %")
