total = 40
cars = 0
for k in range(4):
    cars = cars + 10
    free = total - cars
    rate = free * 100 // total
    print(free, "free")
    print(rate, "%")
    if rate < 30:
        print("ALMOST FULL")
