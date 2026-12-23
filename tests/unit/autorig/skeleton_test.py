"""tools/autorig: naming a generated skeleton, and the hosted tool's rules on money, limits and its cache."""
import os, sys, unittest

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'tools', 'autorig'))
import skeleton as S
import skintokens as T


def person(fingers=3, arm=4, spine=3, swap=False):
    """A standing figure two units tall as an auto-rigger gives it: joints without names, its left hand at +X."""
    j, at = [], {}

    def add(name, head, parent=None):
        at[name] = len(j); j.append({'head': head, 'parent': at[parent] if parent else -1}); return name
    last = add('Hips', (0, 0, 1))
    for n in ('Spine', 'Spine1', 'Spine2')[:spine]:
        last = add(n, (0, 0, 1 + 0.15 * (len(j))), last)
    chest = last
    add('Neck', (0, 0, 1.6), chest); add('Head', (0, 0, 1.7), 'Neck'); add('tip', (0, 0, 1.9), 'Head')
    for side, s in (('Right', -1), ('Left', 1)) if swap else (('Left', 1), ('Right', -1)):
        up = chest
        for k, n in enumerate(('Shoulder', 'Arm', 'ForeArm', 'Hand')[4 - arm:]):
            up = add(side + n, (s * (0.1 + 0.2 * k), 0, 1.5 - 0.1 * k), up)
        hx = s * 0.8
        for f in range(fingers):                                   # (the thumb first along the arm, the rest front to back)
            up = side + 'Hand'
            for n in range(3):
                x = hx + s * (0.02 if f == 0 else 0.1) + s * 0.03 * n
                up = add(f'{side}f{f}{n}', (x, -0.05 + 0.03 * f, 1.1), up)
        up = 'Hips'
        for n, z in (('UpLeg', 0.95), ('Leg', 0.5), ('Foot', 0.1), ('ToeBase', 0.0)):
            up = add(side + n, (s * 0.12, -0.1 if n == 'ToeBase' else 0, z), up)
    return j, at


class Naming(unittest.TestCase):
    def test_every_joint_of_a_person_is_found_on_its_own_side(self):
        for swap in (False, True):
            j, at = person(swap=swap); names = S.name(j)
            for n in at:
                if n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head') or n.startswith(('Left', 'Right')) and 'f' not in n[4:7]:
                    self.assertEqual(names.get(n), at[n], n)
            self.assertNotIn(at['tip'], names.values())

    def test_thumb_and_fingers(self):
        j, at = person(); names = S.name(j)
        self.assertEqual([names['LeftHandThumb1'], names['LeftHandIndex1'], names['LeftHandMiddle3']], [at['Leftf00'], at['Leftf10'], at['Leftf22']])
        self.assertNotIn('LeftHandRing1', names)

    def test_no_fingers_no_shoulder_short_spine(self):
        j, at = person(fingers=0, arm=3, spine=2); names = S.name(j)
        self.assertEqual((names['LeftHand'], names['LeftArm'], names['Spine2']), (at['LeftHand'], at['LeftArm'], at['Spine1']))
        self.assertNotIn('LeftShoulder', names); self.assertNotIn('Spine1', names)

    def test_what_is_no_person_is_refused(self):
        chain = [{'head': (0, 0, i), 'parent': i - 1} for i in range(6)]
        with self.assertRaises(S.NotHumanoid):
            S.name(chain)
        with self.assertRaises(S.NotHumanoid):
            S.name(chain + [{'head': (1, 0, 0), 'parent': -1}])

    def test_even_mirrors_near_pairs_and_leaves_poses(self):
        j, at = person(); names = S.name(j); x, y, z = j[at['LeftArm']]['head']; j[at['LeftArm']]['head'] = (x + 0.02, y, z)
        out = S.even(j, names, 0.05); self.assertAlmostEqual(out['LeftArm'][0], -out['RightArm'][0])
        j[at['LeftHand']]['head'] = (0.2, -0.5, 1.9); out = S.even(j, names, 0.05); self.assertEqual(out['LeftHand'], (0.2, -0.5, 1.9))


class Hosted(unittest.TestCase):
    def test_accounts_that_could_be_charged(self):
        self.assertFalse(T.may_bill(None)); self.assertFalse(T.may_bill({'isPro': False, 'canPay': False, 'orgs': []}))
        for who in ({'isPro': True}, {'canPay': True}, {'orgs': [{'isEnterprise': True}]}):
            self.assertTrue(T.may_bill(who))

    def test_limits_are_told_from_faults(self):
        self.assertTrue(T.is_limit('You have exceeded your GPU quota')); self.assertTrue(T.is_limit('HTTP 429')); self.assertFalse(T.is_limit('out of memory'))

    def test_the_cache_knows_input_settings_and_tag(self):
        a = T.parse_settings([]); b = T.parse_settings(['num_beams=5', 'use_postprocess=true'])
        self.assertEqual((b['num_beams'], b['use_postprocess']), (5, True))
        self.assertEqual(len({T.cache_key(b'x', a), T.cache_key(b'y', a), T.cache_key(b'x', b), T.cache_key(b'x', a, 'b')}), 4)
        self.assertEqual(T.cache_key(b'x', a), T.cache_key(b'x', T.parse_settings([])))
        with self.assertRaises(SystemExit):
            T.parse_settings(['nonsense=1'])


if __name__ == '__main__':
    unittest.main()
