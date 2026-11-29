import unittest

from mesh_check import require_one_shell


def tetra(origin, sign=1):
    a = origin
    b, c, d = [tuple(v + (sign if j == axis else 0) for j, v in enumerate(a))
               for axis in range(3)]
    return [(a, c, b), (a, b, d), (a, d, c), (b, c, d)]


class ConnectivityTest(unittest.TestCase):
    def test_one_shell(self):
        require_one_shell(tetra((0, 0, 0)))

    def test_disjoint_or_touching_at_one_vertex(self):
        for other in (tetra((3, 0, 0)), tetra((0, 0, 0), -1)):
            with self.subTest(other=other), self.assertRaisesRegex(ValueError, "found 2"):
                require_one_shell(tetra((0, 0, 0)) + other)


if __name__ == "__main__":
    unittest.main()
