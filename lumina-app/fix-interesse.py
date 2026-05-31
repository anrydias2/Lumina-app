#!/usr/bin/env python3
"""Fix interesse.ejs issues: card layout, SVG size, data attributes"""
import re

with open('src/views/public/interesse.ejs', 'r') as f:
    content = f.read()

changes = 0

# Fix 1: Remove width="48" height="48" from placeholder SVG in JS
# Original: <svg xmlns=\"http://www.w3.org/2000/svg\" width=\"48\" height=\"48\" viewBox=\"0 0 24 24\"
old = 'width="48" height="48" viewBox="0 0 24 24"'
new = 'viewBox="0 0 24 24"'
if old in content:
    content = content.replace(old, new, 1)
    changes += 1
    print("Fix 1: SVG placeholder - removed fixed width/height")

# Fix 2: Replace onclick to use (id, el) instead of (id, nome, placa, valorSem, el)
old_onclick = "selecionarVeiculoUnificado(' + v.id + ', \\'' + v.modelo.replace(/'/g, \"\\\\'\") + '\\', \\'' + (v.placa || '') + '\\', ' + (v.valor_semanal || 0) + ', this)"
new_onclick = "selecionarVeiculoUnificado(' + v.id + ', this)"
if old_onclick in content:
    content = content.replace(old_onclick, new_onclick, 1)
    changes += 1
    print("Fix 2a: onclick simplified to (id, el)")

# Fix 2b: Also handle version without escaped quotes in different form
if old_onclick not in content and "selecionarVeiculoUnificado(' + v.id + ', this)" not in content:
    # Try to find and replace with a more flexible pattern
    pattern = r"selecionarVeiculoUnificado\(' \+ v\.id \+ ',.*?this\)"
    matches = re.findall(pattern, content)
    if matches:
        content = re.sub(pattern, "selecionarVeiculoUnificado(' + v.id + ', this)", content)
        changes += 1
        print(f"Fix 2b: onclick simplified via regex, found: {matches[0][:80]}...")

# Fix 3: Add data attributes to card div
# Card div starts with: class="veiculo-card-unified..." data-id="' + v.id + '"
old_card = "class=\"veiculo-card-unified' + isSelected + '\" data-id=\"' + v.id + '\""
new_card = "class=\"veiculo-card-unified' + isSelected + '\" data-id=\"' + v.id + '\" data-nome=\"' + (v.marca ? v.marca + ' ' : '') + v.modelo.replace('\"', '&quot;') + '\" data-placa=\"' + (v.placa || '') + '\" data-valor=\"' + (v.valor_semanal || 0) + '\""
if old_card in content:
    content = content.replace(old_card, new_card, 1)
    changes += 1
    print("Fix 3: Added data-nome, data-placa, data-valor to card div")

# Fix 4: Update selecionarVeiculoUnificado function
old_func = """function selecionarVeiculoUnificado(id, nome, placa, valorSem, el) {
  document.querySelectorAll('.veiculo-card-unified').forEach(function(c) { c.classList.remove('selected'); });
  el.classList.add('selected');
  selectedVeiculo = { id: id, nome: nome, placa: placa, valor_semanal: valorSem };"""
new_func = """function selecionarVeiculoUnificado(id, el) {
  document.querySelectorAll('.veiculo-card-unified').forEach(function(c) { c.classList.remove('selected'); });
  el.classList.add('selected');
  var cardNome = el.getAttribute('data-nome') || '';
  var cardPlaca = el.getAttribute('data-placa') || '';
  var cardValor = parseFloat(el.getAttribute('data-valor')) || 0;
  selectedVeiculo = { id: id, nome: cardNome, placa: cardPlaca, valor_semanal: cardValor };"""
if old_func in content:
    content = content.replace(old_func, new_func, 1)
    changes += 1
    print("Fix 4: Updated selecionarVeiculoUnificado to use data attributes")

# Fix 5: Move veiculo-card-check outside of veiculo-card-info
old_close = "        html += '<div class=\"veiculo-card-check' + (isSelected ? ' checked' : '') + '\">✓</div>';\n        html += '</div></div>';"
new_close = """        html += '</div>';
        html += '<div class="veiculo-card-check' + (isSelected ? ' checked' : '') + '\\"\\u2713</div>';
        html += '</div>';"""
if old_close in content:
    content = content.replace(old_close, new_close, 1)
    changes += 1
    print("Fix 5: Moved check div outside card-info", changes)

with open('src/views/public/interesse.ejs', 'w') as f:
    f.write(content)

print(f"\nTotal changes: {changes}")

# Verify
with open('src/views/public/interesse.ejs', 'r') as f:
    updated = f.read()

print("\n=== Verification ===")
checks = {
    "data-nome=": "data-nome=" in updated,
    "data-placa=": "data-placa=" in updated, 
    "data-valor=": "data-valor=" in updated,
    "selecionarVeiculoUnificado(id, el)": "selecionarVeiculoUnificado(id, el)" in updated,
    "onclick(id, el)": "selecionarVeiculoUnificado(' + v.id + ', this)" in updated,
    "getAttribute('data-nome')": "getAttribute('data-nome')" in updated,
    "SVG fixed size removed": 'width="48" height="48"' not in updated,
    "checkmark typo fixed": "check' + (isSelected" not in updated,
}
for check, result in checks.items():
    print(f"  {check}: {'OK' if result else 'FAIL'}")
