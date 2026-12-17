"""Server-only Storage client. Never returns or logs project API credentials."""
import json
import os
import re
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen
from analysis_artifact import BUCKET


class Storage:
    def __init__(self):
        self.project = os.environ['SUPABASE_PROJECT_REF']
        if not self.project.isalnum():
            raise ValueError('Invalid project reference')
        self.base = f'https://{self.project}.supabase.co/storage/v1'
        self.key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
        if not self.key:
            req = Request(f'https://api.supabase.com/v1/projects/{self.project}/api-keys?reveal=true',
                          headers={'Authorization': 'Bearer ' + os.environ['SUPABASE_ACCESS_TOKEN']})
            with urlopen(req, timeout=15) as response:
                keys = json.load(response)
            self.key = next((k['api_key'] for k in keys if k.get('name') == 'service_role'), None) or next((k['api_key'] for k in keys if k.get('type') == 'secret'), None)
        if not self.key:
            raise ValueError('No server Storage credential is available')

    def request(self, path, method='GET', value=None, raw=None, content_type='application/json', cache='60'):
        body = raw if raw is not None else json.dumps(value).encode() if value is not None else None
        req = Request(self.base + path, data=body, method=method,
                      headers={'apikey': self.key, 'Authorization': 'Bearer ' + self.key,
                               'Content-Type': content_type, 'x-upsert': 'true',
                               'Cache-Control': 'max-age=' + cache})
        with urlopen(req, timeout=20) as response:
            data = response.read()
            return json.loads(data) if data else None

    def ensure_bucket(self):
        try:
            existing = self.request('/bucket/' + BUCKET)
        except HTTPError as error:
            if error.code not in (400, 404):
                raise
            self.request('/bucket', 'POST', dict(id=BUCKET, name=BUCKET, public=True,
                         file_size_limit=16 * 1024 * 1024,
                         allowed_mime_types=['application/octet-stream', 'application/json']))
            existing = self.request('/bucket/' + BUCKET)
        if existing.get('public') is not True:
            raise ValueError('Analysis bucket must contain public statistics only')

    def put(self, key, data, content_type, cache):
        return self.request('/object/' + BUCKET + '/' + quote(key, safe='/'), 'POST',
                            raw=data, content_type=content_type, cache=cache)

    def list(self, prefix):
        result, offset = [], 0
        while True:
            batch = self.request('/object/list/' + BUCKET, 'POST',
                                 dict(prefix=prefix, limit=100, offset=offset,
                                      sortBy=dict(column='name', order='asc')))
            result.extend(batch)
            if len(batch) < 100:
                return result
            offset += len(batch)

    def remove(self, keys):
        for start in range(0, len(keys), 100):
            self.request('/object/' + BUCKET, 'DELETE', dict(prefixes=keys[start:start + 100]))


def prune(execute=None, storage=None):
    # Only remove this format's objects after PostgreSQL has removed the snapshot.
    # No direct SQL mutations of storage.objects: use Storage to remove actual bytes.
    if execute is None:
        from publish import query
        execute = query
    storage = storage or Storage()
    candidates = [x['name'] for x in storage.list('') if re.fullmatch('[a-f0-9]{64}', x['name'])]
    removed = []
    for sid in candidates:
        if execute(f"select id from public.statistics_snapshots where id='{sid}'"):
            continue
        keys = [sid + '/v1/' + x['name'] for x in storage.list(sid + '/v1')
                if x['name'] == 'manifest.json' or re.fullmatch(r'analysis-[a-f0-9]{64}\.bin\.gz', x['name'])]
        storage.remove(keys)
        removed.extend(keys)
    return dict(removedObjects=len(removed))
