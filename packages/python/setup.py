# This file was generated with the assistance of an AI coding tool.
"""A wheel for each system: the library is for one, and any Python 3 can load it."""

import platform

from setuptools import setup
from setuptools.command.bdist_wheel import bdist_wheel


class Wheel(bdist_wheel):
    def finalize_options(self):
        super().finalize_options()
        self.root_is_pure = False

    def get_tag(self):
        # Python for a Mac can be for two processors, and the library is for this one
        return "py3", "none", super().get_tag()[2].replace("universal2", platform.machine())


setup(cmdclass={"bdist_wheel": Wheel})
