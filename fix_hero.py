import re
with open('src/components/hero/HeroBanner.tsx', 'r') as f:
    content = f.read()
# Let's just find the last button and replace everything after it
idx = content.rfind('<ChevronRight className="w-4 h-4" />')
if idx != -1:
    end_idx = content.find('</button>', idx)
    if end_idx != -1:
        new_content = content[:end_idx + 9] + '\n        </div>\n      </div>\n    </>\n  );\n};\n'
        with open('src/components/hero/HeroBanner.tsx', 'w') as f:
            f.write(new_content)
