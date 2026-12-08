"""Run the spreadsheet skill's XLSX default setter with a Windows chmod shim."""
import os
import runpy
import sys

tool = r"C:\Users\MY PC\.codex\plugins\cache\openai-primary-runtime\spreadsheets\26.1205.10035\skills\spreadsheets\container_tools\set_default_font.py"

# Windows Python does not expose os.fchmod; preserving Unix permission bits on
# the temporary output is unnecessary for this local workbook.
if not hasattr(os, "fchmod"):
    os.fchmod = lambda _fd, _mode: None

sys.argv = [tool, *sys.argv[1:]]
runpy.run_path(tool, run_name="__main__")
