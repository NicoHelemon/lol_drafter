"""Unofficial Lolalytics collector: public Build HTML + website build-team JSON.

Uses ordinary HTTPS with inherited proxy/TLS trust, no authentication bypass.
Source API carries a restrictive third-party usage notice; this program does not
claim a data license. Runs locally; publication is a separate existing command.
One central snapshot, never a source request per room/pick. No sample thresholds.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import threading
from datetime import datetime, timezone
import gzip
import hashlib
import io
from http.client import IncompleteRead
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, build_opener
from urllib.robotparser import RobotFileParser

from inspect_lolalytics import inspect, QwikHTML, References, ROLES, normalize_groups, COLUMNS
from pipeline import CONTEXT, ROOT, atomic_write, build, encoded, verify
from probe import NoRedirects

HOSTS = {'lolalytics.com', 'a1.lolalytics.com'}
USER_AGENT = 'DraftroomResearch/0.2 (pairwise statistics; sequential cached requests)'


def urls(slug, lane):
    query = dict(lane=lane, patch='14')
    return (f'https://lolalytics.com/lol/{slug}/build/?{urlencode(query)}',
            'https://a1.lolalytics.com/mega/?' + urlencode(dict(
                ep='build-team', v='1', patch='14', c=slug, lane=lane,
                tier='emerald_plus', queue='ranked', region='all')))


def parse_team(raw, candidate, lane):
    data = json.loads(raw)
    if (not isinstance(data, dict) or not isinstance(data.get('response'), dict)
            or data['response'].get('valid') is not True
            or data.get('team_h') != COLUMNS or not isinstance(data.get('team'), dict)
            or set(data['team']) != set(ROLES) - {lane}):
        keys = list(data)[:12] if isinstance(data, dict) else type(data).__name__
        status = data.get('status') if isinstance(data, dict) else None
        roles = list(data.get('team', {})) if isinstance(data, dict) and isinstance(data.get('team'), dict) else None
        raise ValueError(f'Invalid or changed build-team response/schema/role groups: keys={keys}, status={status}, roles={roles}')
    pairs, _, _ = normalize_groups(data['team'], 'with', candidate, lane, data['team_h'])
    return pairs


def catalogue_map(raw):
    parser = QwikHTML(); parser.feed(raw.decode())
    if len(parser.blocks) != 1:
        raise ValueError('Expected a public Qwik champion registry')
    objects = json.loads(parser.blocks[0])['objs']; refs = References(objects)
    registries = [o for o in objects if isinstance(o, dict) and {'champPath', 'champId'} <= o.keys()]
    if len(registries) != 1:
        raise ValueError('Ambiguous champion registry')
    paths = refs.read(registries[0]['champPath'])
    local = json.loads((ROOT / 'src/data/champions.json').read_text())
    result = {}
    import re
    for champion in local:
        slug = paths.get(champion['id'])
        if not isinstance(slug, str) or not re.fullmatch('[a-z0-9]+', slug):
            raise ValueError(f"Missing verified source slug for champion {champion['id']}")
        if slug in result:
            raise ValueError('Duplicate source slug')
        result[slug] = int(champion['id'])
    return result


def verify_missing_page(raw, url, candidate, lane):
    """Verify the source's real 404 route; never accept a generic proxy/error page."""
    parser = QwikHTML(); parser.feed(raw.decode('utf-8'))
    if len(parser.blocks) != 1 or b'404 Resource Not Found' not in raw:
        raise ValueError('Unverified Build 404; current snapshot preserved')
    objects = json.loads(parser.blocks[0])['objs']; refs = References(objects)
    routes = [o for o in objects if isinstance(o, dict) and {'path','cid','champion','mode','tier','region','patch','lane'} <= o.keys()]
    if len(routes) != 1 or any(isinstance(o, dict) and {'header','enemy_h','enemy','nav'} <= o.keys() for o in objects):
        raise ValueError('Ambiguous Build 404; current snapshot preserved')
    expected = dict(path=urlparse(url).path, cid=candidate, champion=urlparse(url).path.split('/')[2],
                    mode='ranked', tier='emerald_plus', region='all', patch='14', lane=lane)
    if {k:refs.read(routes[0][k]) for k in expected} != expected:
        raise ValueError('Build 404 context mismatch')


def verify_missing_build(raw, url, candidate, lane, synergy):
    """A source 404 for a tiny role is missing Against data, never a zero delta.

    Require the genuine public error page to name the exact requested context
    and a valid independent synergy response with the same tiny game total in
    all four ally roles. Common-role outages and malformed pages still fail.
    """
    verify_missing_page(raw, url, candidate, lane)
    totals = {role:sum(p['games'] for p in synergy if p['otherRole']==role) for role in ROLES.values() if role!=ROLES[lane]}
    if len(set(totals.values())) != 1 or not 1 <= max(totals.values()) <= 100:
        raise ValueError('Build 404 is not a verified tiny-role absence; current snapshot preserved')
    return max(totals.values())


def team_absence(raw):
    try:
        value = json.loads(raw)
        return type(value) is dict and set(value) == {'status'} and type(value['status']) is int and value['status'] == 404
    except (ValueError, UnicodeDecodeError):
        return False


def read_validated(fetcher, url, validator):
    if isinstance(fetcher, Fetcher):
        return fetcher.get(url, validator=validator)
    raw, record = fetcher.get(url)
    validator(raw, record.get('status', 200))
    return raw, record


def verify_unavailable_role(fetcher, raw, url, candidate, slug, lane):
    verify_missing_page(raw, url, candidate, lane)
    # A second, healthy role must identify this champion/context and show the
    # requested role as marginal. A source-wide/common-role outage still fails.
    failures = []
    for control_lane in ['support', 'top', 'middle', 'bottom', 'jungle']:
        if control_lane == lane:
            continue
        control_url = urls(slug, control_lane)[0]
        def validate_control(body, status):
            if status != 200:
                raise ValueError('Absence control page must be available')
            audit = inspect(body, control_url)
            if audit['candidateChampionId'] != str(candidate):
                raise ValueError('Absence control champion mismatch')
            return 'statistics'
        try:
            body, record = read_validated(fetcher, control_url, validate_control)
        except HTTPError as error:
            if error.code != 404:
                raise
            failures.append(control_lane)
            continue
        audit = inspect(body, control_url)
        stats = audit.get('roleStatistics')
        if not stats or stats['games'] < 1000 or stats['lanePercent'] < 5:
            failures.append(control_lane)
            continue
        share = audit['candidateLaneDistribution'].get('lanes', {}).get(lane)
        if type(share) not in (int, float) or share != 0:
            raise ValueError('Unavailable role is not independently verified as marginal; current snapshot preserved')
        return dict(reason='build_and_synergy_unavailable', control=record,
                    reportedLanePercent=share, sampleCount=None)
    raise ValueError(f'No healthy independent role page to verify absence ({failures}); current snapshot preserved')


class Fetcher:
    def __init__(self, directory, interval=1.0, not_before=None):
        if interval < .5:
            raise ValueError('Interval must be >= 0.5 seconds')
        self.directory = Path(directory); self.directory.mkdir(parents=True, exist_ok=True)
        self.not_before = not_before
        self.interval = interval; self.last_started = 0.; self.network_requests = 0
        self.rate_lock = threading.Lock()
        self.url_locks = {}
        self.url_locks_guard = threading.Lock()
        self.cooldown_until = 0.
        self.opener = build_opener(NoRedirects)
        self.rules = {}

    def url_lock(self, url):
        with self.url_locks_guard:
            return self.url_locks.setdefault(url, threading.RLock())

    def remember(self, url, raw, record, validation):
        with self.url_lock(url):
            return self._remember(url, raw, record, validation)

    def _remember(self, url, raw, record, validation):
        key = hashlib.sha256(url.encode()).hexdigest()
        record = dict(record, validation=validation)
        atomic_write(self.directory / f'{key}.gz', gzip.compress(raw, mtime=0))
        atomic_write(self.directory / f'{key}.json', encoded(record))
        return record

    def discard(self, url):
        key = hashlib.sha256(url.encode()).hexdigest()
        (self.directory / f'{key}.json').unlink(missing_ok=True)
        (self.directory / f'{key}.gz').unlink(missing_ok=True)

    @staticmethod
    def missing_error(url, raw, record):
        error = HTTPError(url, 404, 'Verified source absence', {}, io.BytesIO(raw))
        error.acquisition_record = record
        return error

    def get(self, url, validator=None):
        # A verification page can also be a queued ordinary target. Coalesce
        # concurrent readers, and commit each body/checksum pair under one lock.
        with self.url_lock(url):
            return self._get(url, validator)

    def _get(self, url, validator=None):
        parsed = urlparse(url)
        if parsed.scheme != 'https' or parsed.netloc not in HOSTS:
            raise ValueError('Unexpected collection destination')
        if parsed.path != '/robots.txt':
            if parsed.netloc not in self.rules:
                raw, _ = self.get(f'https://{parsed.netloc}/robots.txt')
                rules = RobotFileParser(); rules.parse(raw.decode().splitlines())
                self.rules[parsed.netloc] = rules
            if not self.rules[parsed.netloc].can_fetch(USER_AGENT, url):
                raise ValueError('Source robots.txt disallows this URL')
        key = hashlib.sha256(url.encode()).hexdigest()
        record_path = self.directory / f'{key}.json'
        body_path = self.directory / f'{key}.gz'
        if record_path.exists():
            record = json.loads(record_path.read_text())
            raw = gzip.decompress(body_path.read_bytes())
            fetched = datetime.fromisoformat(record['fetchedAt'])
            age = (datetime.now(timezone.utc) - fetched).total_seconds()
            if record['url'] != url or hashlib.sha256(raw).hexdigest() != record['sha256']:
                raise ValueError('Acquisition cache corrupted; refusing silent replacement')
            if age < -300 or age > 48 * 3600:
                raise ValueError('Acquisition cache older than 48h or in the future; use a new run directory')
            kind = None
            try:
                if validator:
                    kind = validator(raw, record.get('status', 200))
                usable = not self.not_before or fetched >= self.not_before
                usable = usable and (kind != 'absence-candidate' or record.get('validation') == 'verified-absence-v1')
            except (ValueError, KeyError, TypeError):
                usable = False
            if usable:
                if record.get('status') == 404:
                    raise self.missing_error(url, raw, record)
                return raw, record
            # Transport integrity is not semantic validity. Re-fetch invalid or
            # too-old cached responses; a 200 error payload is not verified data.
            self.discard(url)
        for attempt in range(3):
            with self.rate_lock:
                time.sleep(max(0., self.interval - (time.monotonic() - self.last_started),
                               self.cooldown_until - time.monotonic()))
                self.last_started = time.monotonic(); self.network_requests += 1
            try:
                with self.opener.open(Request(url, headers={'User-Agent': USER_AGENT}), timeout=30) as response:
                    if response.status != 200:
                        raise ValueError('Unexpected HTTP status')
                    raw = response.read(10_000_001)
                    if len(raw) > 10_000_000:
                        raise ValueError('Source response exceeds 10 MB')
                    record = dict(url=url, status=response.status, bytes=len(raw),
                                  sha256=hashlib.sha256(raw).hexdigest(),
                                  fetchedAt=datetime.now(timezone.utc).isoformat(),
                                  httpDate=response.headers.get('Date'),
                                  contentType=response.headers.get('Content-Type'))
                kind = validator(raw, response.status) if validator else 'transport-only'
                if kind != 'absence-candidate':
                    record = self.remember(url, raw, record, kind)
                return raw, record
            except HTTPError as error:
                if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                    raise
                retry = error.headers.get('Retry-After', '')
                if retry:
                    from email.utils import parsedate_to_datetime
                    try:
                        delay = float(retry)
                    except ValueError:
                        delay = (parsedate_to_datetime(retry) - datetime.now(timezone.utc)).total_seconds()
                    if delay > 60:
                        raise RuntimeError(f'Rate limited; retry after {delay:.0f}s using the same run directory') from error
                    with self.rate_lock:
                        self.cooldown_until = max(self.cooldown_until, time.monotonic() + max(0, delay))
                else:
                    with self.rate_lock:
                        self.cooldown_until = max(self.cooldown_until, time.monotonic() + 2 ** attempt)
            except (ValueError, KeyError, TypeError) as error:
                if attempt == 2:
                    raise ValueError(f'Invalid source response at {url}: {error}') from error
                time.sleep(2 ** attempt)
            except (URLError, TimeoutError, IncompleteRead, ConnectionError):
                if attempt == 2:
                    raise
                time.sleep(2 ** attempt)
        raise RuntimeError('Unreachable')


def collect(directory, all_candidates=False, candidates=None, interval=1., fetcher=None, workers=2):
    directory = Path(directory); directory.mkdir(parents=True, exist_ok=True)
    from schedule import check as freshness_check
    not_before = datetime.fromisoformat(freshness_check()['dailyTarget'])
    fetcher = fetcher or Fetcher(directory / 'responses', interval, not_before=not_before)
    seed_url = urls('renekton', 'top')[0]
    def validate_seed(raw, status):
        if status != 200:
            raise ValueError('Seed page must be available')
        catalogue_map(raw); inspect(raw, seed_url)
        return 'statistics'
    seed, _ = read_validated(fetcher, seed_url, validate_seed)
    registry = catalogue_map(seed)
    targets = ([(slug, lane) for slug in sorted(registry) for lane in ROLES]
               if all_candidates else [tuple(value.split(':')) for value in candidates or []])
    if not targets or len(targets) != len(set(targets)):
        raise ValueError('Expected a nonempty unique target list')
    if any(slug not in registry or lane not in ROLES for slug, lane in targets):
        raise ValueError('Unknown champion slug or lane')
    run_path = directory / 'acquisition.json'
    if run_path.exists():
        report = json.loads(run_path.read_text())
        if report['targets'] != [list(t) for t in targets] or report['context'] != CONTEXT:
            raise ValueError('Resume requires exactly the same targets/context')
        if report.get('finishedAt'):
            verify(directory / 'snapshots' / report['snapshotId'])
            return report
    else:
        report = dict(startedAt=datetime.now(timezone.utc).isoformat(), context=CONTEXT,
                      targets=[list(t) for t in targets], completed={},
                      source='Lolalytics unofficial: public Build HTML + website build-team JSON')
    if workers not in (1, 2):
        raise ValueError('At most two concurrent source requests')
    if isinstance(fetcher, Fetcher):
        for host in HOSTS:
            if host not in fetcher.rules:
                robots, _ = fetcher.get(f'https://{host}/robots.txt')
                rules = RobotFileParser(); rules.parse(robots.decode().splitlines())
                fetcher.rules[host] = rules
    all_pairs = []
    stop = threading.Event()
    failures = []
    absence_controls = {}
    absence_lock = threading.Lock()
    def collect_target_data(target):
        slug, lane = target
        candidate = registry[slug]
        build_url, team_url = urls(slug, lane)
        missing = None
        def validate_build(raw, status):
            if status == 404:
                verify_missing_page(raw, build_url, candidate, lane)
                return 'absence-candidate'
            audit = inspect(raw, build_url)
            if audit['candidateChampionId'] != str(candidate):
                raise ValueError('Candidate identity differs from registry')
            return 'statistics'
        def validate_team(raw, status):
            if status in (200, 404) and team_absence(raw):
                return 'absence-candidate'
            parse_team(raw, candidate, lane)
            return 'statistics'
        try:
            raw, html_record = read_validated(fetcher, build_url, validate_build)
        except HTTPError as error:
            if error.code != 404:
                raise
            raw = error.read(10_000_001)
            if len(raw) > 10_000_000:
                raise ValueError('Source response exceeds 10 MB') from error
            missing = raw
            html_record = getattr(error, 'acquisition_record', None) or dict(
                url=build_url,status=404,bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),
                fetchedAt=datetime.now(timezone.utc).isoformat())
        try:
            team_raw, team_record = read_validated(fetcher, team_url, validate_team)
        except HTTPError as error:
            if error.code != 404:
                raise
            team_raw = error.read(10_000_001)
            if not team_absence(team_raw):
                raise ValueError('Unverified synergy 404 response') from error
            team_record = getattr(error, 'acquisition_record', None) or dict(
                url=team_url,status=404,bytes=len(team_raw),sha256=hashlib.sha256(team_raw).hexdigest(),
                fetchedAt=datetime.now(timezone.utc).isoformat())
        if team_absence(team_raw):
            if missing is None:
                raise ValueError('Synergy reports absence but Build is available; refusing an unverified partial context')
            with absence_lock:
                control_key = (slug, lane)
                if control_key not in absence_controls:
                    absence_controls[control_key] = verify_unavailable_role(fetcher,missing,build_url,candidate,slug,lane)
                proof = absence_controls[control_key]
            html_record['unavailableRole'] = proof
            if isinstance(fetcher, Fetcher):
                html_record = fetcher.remember(build_url, missing, html_record, 'verified-absence-v1')
                team_record = fetcher.remember(team_url, team_raw, dict(team_record,unavailableRole=proof), 'verified-absence-v1')
            return slug, lane, [], html_record, team_record, None
        synergy = parse_team(team_raw, candidate, lane)
        if missing is not None:
            html_record['unavailableBuildGames'] = verify_missing_build(missing,build_url,candidate,lane,synergy)
            if isinstance(fetcher, Fetcher):
                html_record = fetcher.remember(build_url, missing, html_record, 'verified-absence-v1')
            audit = {'observations':[], 'roleStatistics':None}
        else:
            audit = inspect(raw, build_url)
        pairs = audit['observations'] + synergy
        return slug, lane, pairs, html_record, team_record,audit.get('roleStatistics')
    def collect_target(target):
        if stop.is_set():
            # Do not raise the same exception instance in hundreds of queued
            # futures: that grows a shared traceback and hides the first cause.
            raise RuntimeError('Collection stopped after a source error') from failures[0]
        try:
            return collect_target_data(target)
        except Exception as error:
            failures.append(error); stop.set()
            slug, lane = target
            failure = dict(target=f'{slug}:{lane}',candidateChampionId=str(registry[slug]),
                           buildUrl=urls(slug,lane)[0],teamUrl=urls(slug,lane)[1],
                           errorType=type(error).__name__,error=str(error),at=datetime.now(timezone.utc).isoformat())
            atomic_write(directory / 'failure.json', encoded(failure))
            print(json.dumps({'sourceFailure':failure}), flush=True)
            raise RuntimeError(f"Source acquisition failed for {slug}:{lane}: {error}") from error
    pool = ThreadPoolExecutor(max_workers=workers)
    catalogue_rows=[]
    try:
        for index, result in enumerate(pool.map(collect_target, targets), 1):
            slug, lane, pairs, html_record, team_record,role_stats = result
            if role_stats is not None:catalogue_rows.append(role_stats)
            all_pairs.extend(pairs)
            counts = dict(Counter(p['relation'] for p in pairs))
            report['completed'][f'{registry[slug]}:{ROLES[lane]}'] = dict(
                counts=counts, zero=sum(p['delta2'] == 0 for p in pairs),
                below100=sum(p['games'] < 100 for p in pairs), sources=[html_record, team_record])
            atomic_write(run_path, encoded(report))
            absence = ' verified-unavailable' if 'unavailableRole' in html_record else ''
            print(f'{index}/{len(targets)} {slug}:{lane} vs={counts.get("vs", 0)} with={counts.get("with", 0)}{absence}', flush=True)
    finally:
        pool.shutdown(wait=True, cancel_futures=True)
    finished = datetime.now(timezone.utc).isoformat()
    if isinstance(fetcher, Fetcher):
        publication_target = datetime.fromisoformat(freshness_check()['dailyTarget'])
        if any(datetime.fromisoformat(source['fetchedAt']) < publication_target
               for completed in report['completed'].values() for source in completed['sources']):
            raise ValueError('Acquisition crossed the daily target; resume to refresh older responses before publication')
    # Never advance the local snapshot pointer until all requested candidates validate.
    document = dict(id='lolalytics-' + report['startedAt'], patch='14d', tier='Emerald+',
                    source=report['source'], importedAt=finished, fictional=False,
                    context=CONTEXT, pairs=all_pairs)
    missing_builds = {key:value['sources'][0] for key,value in report['completed'].items() if 'unavailableBuildGames' in value['sources'][0] or 'unavailableRole' in value['sources'][0]}
    report['unavailableBuilds'] = missing_builds
    report['unavailableRoles'] = {key:value['unavailableRole'] for key,value in missing_builds.items() if 'unavailableRole' in value}
    if all_candidates and len(catalogue_rows)+len(missing_builds)!=len(targets):
        raise ValueError('Incomplete role catalogue; current snapshot preserved')
    if catalogue_rows:
        from role_catalogue import document as role_document
        document['roleCatalogue']=role_document(catalogue_rows,finished)
    manifest = build(document, directory / 'snapshots')
    atomic_write(directory / 'dataset.json', encoded(document))
    report.update(finishedAt=finished, snapshotId=manifest['metadata']['snapshotId'],
                  pairCount=manifest['pairCount'], coverage=manifest['coverage'],
                  networkRequestsThisInvocation=fetcher.network_requests)
    atomic_write(run_path, encoded(report))
    verify(directory / 'snapshots' / report['snapshotId'])
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    targets = parser.add_mutually_exclusive_group(required=True)
    targets.add_argument('--all', action='store_true', help='All local champions × all five roles, no thresholds')
    targets.add_argument('--candidate', action='append', help='Exact source slug:lane, e.g. renekton:top')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--interval', type=float, default=1.0)
    parser.add_argument('--workers', type=int, choices=(1, 2), default=2)
    args = parser.parse_args()
    result = collect(args.output, args.all, args.candidate, args.interval, workers=args.workers)
    print(json.dumps({k:result[k] for k in ('snapshotId', 'pairCount', 'coverage')}, indent=2))


if __name__ == '__main__':
    main()
