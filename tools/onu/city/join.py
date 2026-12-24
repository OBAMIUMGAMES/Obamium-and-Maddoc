import json, under_plan as U
mine = []
for n, x, y, z, a, k in json.load(open('plan_mine.json'))['put']: X, Y = U.from_mine(x, y); mine.append([n, round(float(X), 3), round(float(Y), 3), z, round(a + U.MTURN, 4), k])
json.dump(dict(put=json.load(open('plan.json'))['put'] + mine + json.load(open('plan_cave.json'))['put']), open('plan_world.json', 'w'), default=float)
