"""Tap an accessible Android view during the guest-only smoke test."""
import re, subprocess, sys, xml.etree.ElementTree as ET
def shell(*args):
    return subprocess.check_output(['adb','shell',*args],text=True)
shell("uiautomator","dump","/sdcard/ani.xml")
xml=ET.fromstring(shell("cat","/sdcard/ani.xml"))
for node in xml.iter('node'):
    a=node.attrib
    if any(sys.argv[1].lower() in a.get(k,"").lower() for k in ('text','content-desc')):
        x,y,r,b=map(int,re.findall(r'\d+',a['bounds']))
        shell("input","tap",str((x+r)//2),str((y+b)//2))
        break
else:
    print("No accessible element",sys.argv[1])
    sys.exit(1)
