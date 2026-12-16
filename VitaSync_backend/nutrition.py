"""Works out calories, protein, carbs and fat from a food name, e.g. "Masala Dosa" or "2 idli and sambar".

The built-in table covers common Indian and everyday foods per typical serving. Foods not in it are sent to
Gemini when GEMINI_API_KEY is set; otherwise estimate() returns None and the caller asks for a known name.
"""
import json
import os
import re

# name: (serving, kcal, protein g, carbs g, fat g)
FOODS = {
    'masala dosa': ('1 dosa', 387, 7, 50, 17), 'dosa': ('1 dosa', 170, 4, 28, 4.5), 'plain dosa': ('1 dosa', 170, 4, 28, 4.5),
    'idli': ('1 idli', 58, 2, 12, 0.2), 'idli sambar': ('2 idli with sambar', 270, 10, 48, 4), 'sambar': ('1 bowl', 130, 6, 18, 4),
    'medu vada': ('1 vada', 150, 4, 16, 8), 'vada': ('1 vada', 150, 4, 16, 8), 'poha': ('1 plate', 250, 5, 42, 7),
    'upma': ('1 plate', 240, 6, 36, 8), 'aloo paratha': ('1 paratha', 330, 7, 45, 13), 'paratha': ('1 paratha', 260, 5, 36, 10),
    'pongal': ('1 bowl', 310, 9, 45, 10), 'banana smoothie': ('1 glass', 210, 6, 38, 4), 'boiled egg': ('1 egg', 78, 6.3, 0.6, 5.3),
    'egg': ('1 egg', 78, 6.3, 0.6, 5.3), 'omelette': ('2 eggs', 190, 13, 2, 14.5), 'paneer butter masala': ('1 bowl', 450, 16, 14, 37),
    'chicken biryani': ('1 plate', 620, 30, 75, 22), 'mutton biryani': ('1 plate', 700, 32, 75, 30), 'veg biryani': ('1 plate', 480, 10, 70, 17),
    'biryani': ('1 plate', 620, 30, 75, 22), 'rajma chawal': ('1 plate', 480, 16, 80, 10), 'rajma': ('1 bowl', 240, 12, 34, 6),
    'curd rice': ('1 bowl', 330, 9, 52, 9), 'veg pulao': ('1 plate', 390, 8, 62, 12), 'pulao': ('1 plate', 390, 8, 62, 12),
    'fish curry': ('1 bowl', 410, 32, 12, 26), 'chole bhature': ('2 bhature with chole', 650, 18, 78, 30), 'chole': ('1 bowl', 270, 12, 36, 9),
    'lemon rice': ('1 plate', 360, 6, 60, 10), 'dal tadka': ('1 bowl', 260, 13, 32, 9), 'dal': ('1 bowl', 180, 11, 26, 3.5),
    'chapati and sabzi': ('2 chapati with sabzi', 340, 10, 50, 11), 'chapati': ('1 chapati', 120, 3.5, 20, 3), 'roti': ('1 roti', 120, 3.5, 20, 3),
    'sabzi': ('1 bowl', 150, 4, 16, 8), 'palak paneer': ('1 bowl', 380, 17, 14, 28), 'paneer tikka': ('6 pieces', 300, 18, 8, 22),
    'egg curry': ('1 bowl, 2 eggs', 300, 16, 10, 22), 'grilled fish': ('1 fillet', 350, 45, 2, 18), 'fish fry': ('2 pieces', 300, 26, 8, 18),
    'mushroom soup': ('1 bowl', 180, 5, 16, 11), 'tomato soup': ('1 bowl', 120, 3, 18, 4), 'vegetable soup': ('1 bowl', 110, 3, 18, 3),
    'vegetable khichdi': ('1 bowl', 320, 11, 52, 8), 'khichdi': ('1 bowl', 320, 11, 52, 8), 'tandoori chicken': ('2 pieces', 420, 50, 6, 22),
    'chicken curry': ('1 bowl', 380, 30, 10, 24), 'butter chicken': ('1 bowl', 490, 30, 12, 36), 'chicken 65': ('1 plate', 400, 30, 14, 25),
    'grilled chicken': ('1 breast', 280, 45, 0, 11), 'roasted peanuts': ('30 g', 160, 7, 5, 13), 'peanuts': ('30 g', 160, 7, 5, 13),
    'fruit chaat': ('1 bowl', 120, 2, 28, 0.5), 'sprouts salad': ('1 bowl', 140, 9, 22, 2), 'masala chai': ('1 cup', 90, 3, 12, 3.5),
    'tea': ('1 cup with milk', 90, 3, 12, 3.5), 'coffee': ('1 cup with milk', 60, 2, 8, 2.4), 'samosa': ('1 samosa', 260, 5, 30, 14),
    'almonds': ('30 g', 170, 6, 6, 14), 'ragi mudde': ('2 balls', 290, 7, 62, 1.5), 'appam with stew': ('2 appam with stew', 360, 8, 52, 13),
    'appam': ('1 appam', 120, 2, 24, 1.5), 'sambar rice': ('1 plate', 400, 11, 70, 8), 'vada pav': ('1 vada pav', 290, 7, 42, 10),
    'methi thepla': ('2 thepla', 230, 6, 30, 9.5), 'prawn fry': ('1 plate', 330, 28, 8, 21), 'coconut water': ('1 glass', 45, 0.5, 10, 0.2),
    'bisi bele bath': ('1 plate', 420, 12, 66, 12), 'oatmeal': ('1 bowl', 320, 12, 50, 7), 'oats': ('1 bowl', 320, 12, 50, 7),
    'salmon': ('1 fillet', 410, 40, 0, 27), 'greek yogurt': ('1 cup', 150, 15, 8, 6), 'yogurt': ('1 cup', 100, 5, 7, 5.5),
    'curd': ('1 cup', 100, 5, 7, 5.5), 'pasta': ('1 plate', 420, 14, 70, 9), 'salad': ('1 bowl', 120, 3, 14, 6), 'rice': ('1 cup cooked', 205, 4.3, 45, 0.4),
    'brown rice': ('1 cup cooked', 215, 5, 45, 1.8), 'fried rice': ('1 plate', 400, 9, 60, 13), 'noodles': ('1 plate', 380, 9, 55, 13),
    'chicken wrap': ('1 wrap', 420, 28, 40, 15), 'paneer wrap': ('1 wrap', 450, 18, 42, 23), 'veg sandwich': ('1 sandwich', 250, 7, 36, 8),
    'sandwich': ('1 sandwich', 250, 7, 36, 8), 'banana': ('1 banana', 105, 1.3, 27, 0.4), 'apple': ('1 apple', 95, 0.5, 25, 0.3),
    'orange': ('1 orange', 62, 1.2, 15, 0.2), 'mango': ('1 mango', 200, 2.8, 50, 1.3), 'dates': ('4 dates', 120, 1, 32, 0.1),
    'milk': ('1 glass', 150, 8, 12, 8), 'buttermilk': ('1 glass', 40, 2, 5, 1.3), 'lassi': ('1 glass', 260, 8, 40, 7),
    'protein shake': ('1 scoop with water', 200, 25, 12, 5), 'bread': ('1 slice', 80, 3, 14, 1), 'peanut butter': ('2 tbsp', 190, 8, 6, 16),
    'puri': ('1 puri', 100, 2, 12, 5), 'parotta': ('1 parotta', 300, 6, 42, 12), 'pav bhaji': ('1 plate', 400, 10, 55, 16),
    'pani puri': ('6 pieces', 180, 4, 30, 5), 'dhokla': ('4 pieces', 160, 6, 26, 4), 'rasam': ('1 bowl', 60, 2, 9, 2),
    'aloo gobi': ('1 bowl', 220, 5, 24, 12), 'kheer': ('1 bowl', 270, 7, 40, 9), 'gulab jamun': ('1 piece', 150, 2, 24, 5.5),
    'jalebi': ('2 pieces', 150, 1, 28, 4), 'ice cream': ('1 scoop', 210, 3.5, 24, 11), 'pizza': ('1 slice', 285, 12, 36, 10),
    'burger': ('1 burger', 350, 17, 35, 15), 'french fries': ('1 medium portion', 365, 4, 48, 17), 'cornflakes': ('1 bowl with milk', 250, 8, 42, 5),
}

NUMBER_WORDS = {'a': 1, 'an': 1, 'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'half': 0.5}
SEPARATORS = re.compile(r'\s*(?:,|\+|&|\band\b|\bwith\b)\s*', re.I)
MACROS = ('calories', 'protein_g', 'carbs_g', 'fats_g')


def _tokens(text):
    # Lowercase words, singular ("eggs" -> "egg", "idlis" -> "idli") so plurals match the table.
    words = re.sub(r'[^a-z0-9.]+', ' ', text.lower()).split()
    return [w[:-1] if len(w) > 3 and w.endswith('s') and not w.endswith('ss') else w for w in words]


_INDEX = sorted(((tuple(_tokens(name)), name) for name in FOODS), key=lambda item: -len(item[0]))


def _one(text, exact=False):
    """One food with an optional leading quantity ("2 idli"). exact: the words must be a table name exactly."""
    tokens = _tokens(text)
    qty = 1.0
    if tokens and (re.fullmatch(r'\d+(\.\d+)?x?', tokens[0]) or tokens[0] in NUMBER_WORDS):
        qty = NUMBER_WORDS.get(tokens[0]) or float(tokens[0].rstrip('x'))
        tokens = tokens[1:]
    # Longest table name found as consecutive words, e.g. "homemade masala dosa" -> masala dosa.
    name = next((name for key, name in _INDEX if (tuple(tokens) == key if exact else
                 any(tuple(tokens[i:i + len(key)]) == key for i in range(len(tokens) - len(key) + 1)))), None)
    if not name or not 0 < qty <= 20:
        return None
    serving, *values = FOODS[name]
    result = {k: v * qty for k, v in zip(MACROS, values)}
    result['matched'] = f'{name} ({serving})' if qty == 1 else f'{qty:g} × {name} ({serving})'
    return result


def _from_table(food_name):
    # "Appam with Stew" is a dish of its own; "2 idli and sambar" is two foods added together.
    whole = _one(food_name, exact=True)
    if whole:
        return whole
    parts = [p for p in SEPARATORS.split(food_name) if p.strip()]
    found = [_one(p) for p in parts]
    if len(parts) > 1 and all(found):
        total = {k: sum(item[k] for item in found) for k in MACROS}
        total['matched'] = ' + '.join(item['matched'] for item in found)
        return total
    return _one(food_name)


def _from_gemini(food_name):
    key = os.getenv('GEMINI_API_KEY')
    if not key:
        return None
    try:
        from google import genai
        prompt = ('Estimate the nutrition of one typical Indian serving of this food or meal: '
                  f'{json.dumps(food_name)}. Reply with only JSON: '
                  '{"calories": number, "protein_g": number, "carbs_g": number, "fats_g": number, "serving": "short text"}. '
                  'If it is not a food, reply {"calories": 0}.')
        response = genai.Client(api_key=key).models.generate_content(model='gemini-2.5-flash', contents=prompt)
        data = json.loads(re.search(r'\{.*\}', response.text, re.S).group(0))
        values = {k: float(data[k]) for k in MACROS}
        if not 0 < values['calories'] <= 5000 or any(values[k] < 0 or values[k] > 500 for k in MACROS[1:]):
            return None
        values['matched'] = f"AI estimate ({str(data.get('serving', '1 serving'))[:40]})"
        return values
    except Exception:  # no key, quota, bad JSON: the caller reports the food as unknown
        return None


def estimate(food_name):
    """{'calories': int, 'protein_g', 'carbs_g', 'fats_g': float, 'matched': str}, or None if unknown."""
    result = _from_table(food_name) or _from_gemini(food_name)
    if not result:
        return None
    return {'calories': int(round(result['calories'])), **{k: round(result[k], 1) for k in MACROS[1:]},
            'matched': result['matched']}


if __name__ == '__main__':  # self-check: python nutrition.py
    for name, (_, kcal, p, c, f) in FOODS.items():
        assert abs(4 * p + 4 * c + 9 * f - kcal) <= 0.15 * kcal, f'{name}: macros do not add up to {kcal} kcal'
    assert estimate('Masala Dosa')['calories'] == 387
    assert estimate('2 Boiled Eggs')['calories'] == 156
    assert estimate('3 chapatis')['calories'] == 360
    assert estimate('Appam with Stew')['calories'] == 360
    assert estimate('2 idli and sambar')['calories'] == 2 * 58 + 130
    assert estimate('Homemade chicken biryani')['calories'] == 620
    assert estimate('Oatmeal Bowl')['calories'] == 320
    os.environ.pop('GEMINI_API_KEY', None)
    assert estimate('qwerty zzz') is None
    print(f'nutrition self-check ok ({len(FOODS)} foods)')
