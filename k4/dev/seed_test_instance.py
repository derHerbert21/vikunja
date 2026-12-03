"""Fills a local, throwaway Vikunja test instance with demo data for the filter bar.

Usage: python3 -I k4/dev/seed_test_instance.py [api base url]
Reads the test users from k4/dev/test-credentials.env (generated, never real accounts).
"""
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3456').rstrip('/') + '/api/v1'
CREDS = dict(
    line.split('=', 1)
    for line in (Path(__file__).parent / 'test-credentials.env').read_text().splitlines()
    if '=' in line
)


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    # With SQLite, Vikunja's background jobs sometimes hold the database for a moment and
    # the request fails with "database is locked" (500). The official image does the same.
    for attempt in range(1, 6):
        req = urllib.request.Request(API + path, data=data, method=method)
        req.add_header('Content-Type', 'application/json')
        if token:
            req.add_header('Authorization', 'Bearer ' + token)
        try:
            with urllib.request.urlopen(req) as resp:
                raw = resp.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as err:
            if err.code == 500 and attempt < 5:
                time.sleep(0.3 * attempt)
                continue
            raise SystemExit(f'{method} {path} failed: {err.code} {err.read().decode()[:300]}')


def ensure_user(username, password):
    try:
        call('POST', '/register', {'username': username, 'email': f'{username}@example.test', 'password': password})
    except SystemExit as err:
        if 'already exists' not in str(err) and '1001' not in str(err):
            raise
    return call('POST', '/login', {'username': username, 'password': password})['token']


token = ensure_user(CREDS['TEST_USER'], CREDS['TEST_PASSWORD'])
ensure_user(CREDS['TEST_USER2'], CREDS['TEST_PASSWORD2'])
me = call('GET', '/user', token=token)
anna = [u for u in call('GET', '/users?s=' + CREDS['TEST_USER2'], token=token) if u['username'] == CREDS['TEST_USER2']][0]

project = call('PUT', '/projects', {'title': 'Filter-Test'}, token=token)
call('PUT', f"/projects/{project['id']}/users", {'username': CREDS['TEST_USER2'], 'permission': 1}, token=token)

labels = {}
for title, color in [('Bug', 'e8445a'), ('Kunde A', '1d9e75'), ('Intern', '7f77dd'), ('Wartet', 'ba7517')]:
    labels[title] = call('PUT', '/labels', {'title': title, 'hex_color': color}, token=token)['id']

now = datetime.now(timezone.utc)


def iso(days):
    return (now + timedelta(days=days)).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


tasks = [
    # title, due in days (None = no date), priority, labels, assignee, done
    ('Login-Fehler bei Pocket ID', -2, 4, ['Bug'], me, False),
    ('Angebot Kunde A prüfen', 0, 3, ['Kunde A'], anna, False),
    ('Export-Button fehlt', 3, 2, ['Bug'], None, False),
    ('Mailversand Office 365', 1, 5, ['Bug', 'Kunde A'], me, False),
    ('Onboarding-Doku schreiben', 20, 1, ['Intern'], anna, False),
    ('Rückmeldung vom Kunden abwarten', None, 0, ['Kunde A', 'Wartet'], None, False),
    ('Server-Update eingespielt', -5, 3, ['Intern'], me, True),
    ('Alte Tickets aufräumen', None, 1, [], None, False),
]

for title, due, priority, task_labels, assignee, done in tasks:
    body = {'title': title, 'priority': priority, 'done': done}
    if due is not None:
        body['due_date'] = iso(due)
    task = call('PUT', f"/projects/{project['id']}/tasks", body, token=token)
    for label in task_labels:
        call('PUT', f"/tasks/{task['id']}/labels", {'label_id': labels[label]}, token=token)
    if assignee:
        call('PUT', f"/tasks/{task['id']}/assignees", {'user_id': assignee['id']}, token=token)

views = call('GET', f"/projects/{project['id']}/views", token=token)
print(json.dumps({'project': project['id'], 'views': {v['title']: v['id'] for v in views}}))
