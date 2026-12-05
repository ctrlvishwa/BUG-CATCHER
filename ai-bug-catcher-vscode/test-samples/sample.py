# Test Sample: Python
# Use this file to test code selection detection with AI Bug Catcher

def divide_numbers(a, b):
    # Potential bug: ZeroDivisionError not handled
    return a / b


def find_item_in_list(items, target):
    # Potential bug: IndexError or None returned implicitly
    for i in range(len(items)):
        if items[i] == target:
            return i
    return -1


def process_user_records(records):
    # Potential bug: mutating list during iteration
    for record in records:
        if not record.get("active"):
            records.remove(record)
    return records

# Select any of the functions above and run:
# 'AI Bug Catcher: Analyse Selected Code'
