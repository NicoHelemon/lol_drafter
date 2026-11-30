"""Regression for the actual November 21–29 acquisition failure, with isolated HTTP."""
from datetime import datetime,timedelta,time,timezone
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock,patch
from urllib.error import HTTPError
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts/statistics'))
import collect_lolalytics as collector
from pipeline import verify
from test_collection import FixtureFetcher,Response,FIXTURES
ABSENCE=Path(__file__).parent/'fixtures/source-absence'
BUILD=(ABSENCE/'renata-jungle.html').read_bytes()
TEAM=(ABSENCE/'renata-jungle-team.json').read_bytes()
CONTROL=(ABSENCE/'renata-support.html').read_bytes()

class AbsentFetcher(FixtureFetcher):
    def __init__(self,*,page=BUILD,team=TEAM,control=CONTROL,team_http=200):
        super().__init__();self.page=page;self.team=team;self.control=control;self.team_http=team_http
    def get(self,url):
        if '/renata/build/' in url and 'lane=jungle' in url:
            raise HTTPError(url,404,'missing',{},io.BytesIO(self.page))
        if '/renata/build/' in url:
            return self.control,{'url':url,'status':200}
        if 'c=renata' in url:
            if self.team_http!=200:raise HTTPError(url,self.team_http,'missing',{},io.BytesIO(self.team))
            return self.team,{'url':url,'status':200}
        return super().get(url)

def collect(folder,fetcher):
    with patch.object(collector,'catalogue_map',return_value={'renekton':58,'renata':888}):
        return collector.collect(folder,candidates=['renekton:top','renata:jungle'],fetcher=fetcher,workers=1)

def mutate_control(share):
    from inspect_lolalytics import QwikHTML
    p=QwikHTML();p.feed(CONTROL.decode());data=json.loads(p.blocks[0]);objects=data['objs']
    root=next(o for o in objects if isinstance(o,dict) and {'header','enemy','nav'}<=o.keys())
    nav=objects[int(root['nav'],36)]
    lanes=objects[int(nav['lanes'],36)]
    index=len(objects);objects.append(share)
    def base36(i):
        chars='0123456789abcdefghijklmnopqrstuvwxyz';text=''
        while i:text=chars[i%36]+text;i//=36
        return text or '0'
    lanes['jungle']=base36(index)
    return ('<script type="qwik/json">'+json.dumps(data)+'</script>').encode()

class SourceAbsenceTests(unittest.TestCase):
    def test_real_absence_completes_collection_without_fabricated_zero_or_old_observations(self):
        with tempfile.TemporaryDirectory() as folder:
            result=collect(folder,AbsentFetcher());manifest,groups=verify(Path(folder)/'snapshots'/result['snapshotId'])
            self.assertIn('888:Jungle',result['completed']);self.assertNotIn('888:Jungle',groups)
            proof=result['unavailableRoles']['888:Jungle']
            self.assertIsNone(proof['sampleCount']);self.assertEqual(proof['reportedLanePercent'],0)
            self.assertTrue(groups['58:Top']);self.assertTrue(all(p['candidateChampionId']=='58' for values in groups.values() for p in values))
            self.assertEqual(result['completed']['888:Jungle']['counts'],{})

    def test_real_http_404_with_the_same_explicit_payload_is_also_verified(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertIn('888:Jungle',collect(folder,AbsentFetcher(team_http=404))['unavailableRoles'])

    def test_proxy_404_wrong_context_or_nonzero_role_share_still_abort_and_preserve_the_pointer(self):
        cases=[AbsentFetcher(page=b'Proxy 404'),AbsentFetcher(page=BUILD.replace(b'emerald_plus',b'diamond_plus')),AbsentFetcher(control=mutate_control(25)),AbsentFetcher(control=mutate_control(.1)),AbsentFetcher(control=CONTROL.replace(b'emerald_plus',b'diamond_plus'))]
        for fetcher in cases:
            with self.subTest(fetcher=fetcher),tempfile.TemporaryDirectory() as folder:
                pointer=Path(folder)/'snapshots/current.json';pointer.parent.mkdir();pointer.write_text('previous')
                with self.assertRaisesRegex(RuntimeError,'renata:jungle'):collect(folder,fetcher)
                self.assertEqual(pointer.read_text(),'previous');self.assertFalse((Path(folder)/'dataset.json').exists())
                failure=json.loads((Path(folder)/'failure.json').read_text());self.assertEqual(failure['target'],'renata:jungle');self.assertIn('lane=jungle',failure['teamUrl'])

    def test_control_page_reporting_a_nonzero_role_cannot_validate_the_absence(self):
        for share in [.1,25]:
            with self.subTest(share=share),self.assertRaisesRegex(ValueError,'not independently verified as marginal'):
                collector.verify_unavailable_role(AbsentFetcher(control=mutate_control(share)),BUILD,collector.urls('renata','jungle')[0],888,'renata','jungle')

    def test_only_the_exact_source_absence_payload_is_recognized(self):
        for raw in [b'{}',b'null',b'{"status":"404"}',b'{"status":true}',b'{"status":500}',b'{"status":404,"error":"upstream"}',b'<html>404</html>']:
            with self.subTest(raw=raw):self.assertFalse(collector.team_absence(raw))
        self.assertTrue(collector.team_absence(TEAM))

    def test_malformed_or_server_error_payloads_are_not_silently_accepted_as_absence(self):
        for raw in [b'{"status":500}',b'{"status":404,"error":"upstream"}',b'not json']:
            with self.subTest(raw=raw),tempfile.TemporaryDirectory() as folder:
                with self.assertRaisesRegex(RuntimeError,'renata:jungle'):collect(folder,AbsentFetcher(team=raw))

    def test_missing_synergies_with_an_available_build_are_not_mislabelled_as_dual_absence(self):
        class Available(FixtureFetcher):
            def get(self,url):
                if 'a1.lolalytics' in url:return TEAM,{'url':url,'status':200}
                return super().get(url)
        with tempfile.TemporaryDirectory() as folder,patch.object(collector,'catalogue_map',return_value={'renekton':58}):
            with self.assertRaisesRegex(RuntimeError,'Build is available'):
                collector.collect(folder,candidates=['renekton:top'],fetcher=Available(),workers=1)

    def client(self,folder,respond):
        client=collector.Fetcher(folder)
        def open_response(request,**kwargs):
            if request.full_url.endswith('/robots.txt'):return Response(b'User-agent: *\nAllow: /\n')
            return respond(request)
        client.opener.open=Mock(side_effect=open_response);return client

    def test_invalid_legacy_cached_200_payload_is_refetched_and_replaced_only_with_valid_statistics(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            client=self.client(folder,lambda req:Response((FIXTURES/'renekton-team.json').read_bytes()))
            url=collector.urls('renekton','top')[1]
            record=dict(url=url,status=200,sha256=hashlib.sha256(TEAM).hexdigest(),fetchedAt=datetime.now(timezone.utc).isoformat())
            client.remember(url,TEAM,record,'transport-only')
            def validate(raw,status):
                if collector.team_absence(raw):return 'absence-candidate'
                collector.parse_team(raw,58,'top');return 'statistics'
            raw,new=client.get(url,validator=validate)
            self.assertFalse(collector.team_absence(raw));self.assertEqual(new['validation'],'statistics')
            calls=client.opener.open.call_count;client.get(url,validator=validate);self.assertEqual(client.opener.open.call_count,calls)

    def test_unconfirmed_absence_is_not_cached_but_verified_absence_can_be_reused(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            client=self.client(folder,lambda req:Response(TEAM));url=collector.urls('renata','jungle')[1]
            raw,record=client.get(url,validator=lambda body,status:'absence-candidate')
            key=hashlib.sha256(url.encode()).hexdigest();self.assertFalse(Path(folder,key+'.json').exists())
            client.remember(url,raw,record,'verified-absence-v1');calls=client.opener.open.call_count
            self.assertEqual(client.get(url,validator=lambda body,status:'absence-candidate')[0],TEAM)
            self.assertEqual(client.opener.open.call_count,calls)

    def test_cached_verified_404_preserves_the_original_collection_timestamp(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            client=self.client(folder,lambda req:Response(b'unused'));url=collector.urls('renata','jungle')[0]
            stamp=datetime.now(timezone.utc).isoformat();record=dict(url=url,status=404,sha256=hashlib.sha256(BUILD).hexdigest(),fetchedAt=stamp)
            client.remember(url,BUILD,record,'verified-absence-v1')
            def validate(raw,status):collector.verify_missing_page(raw,url,888,'jungle');return 'absence-candidate'
            with self.assertRaises(HTTPError) as result:client.get(url,validator=validate)
            self.assertEqual(result.exception.read(),BUILD);self.assertEqual(result.exception.acquisition_record['fetchedAt'],stamp)

    def test_transient_200_schema_errors_are_retried_without_poisoning_cache(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            client=self.client(folder,lambda req:Response(b'{"status":500}'));url=collector.urls('renekton','top')[1]
            with self.assertRaisesRegex(ValueError,'Invalid source response'):
                client.get(url,validator=lambda raw,status:collector.parse_team(raw,58,'top'))
            self.assertEqual(client.opener.open.call_count,4) # robots + three bounded attempts
            self.assertFalse(Path(folder,hashlib.sha256(url.encode()).hexdigest()+'.json').exists())

    def test_cached_response_from_before_the_daily_target_is_refetched(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            now=datetime.now(timezone.utc);client=self.client(folder,lambda req:Response(b'fresh'))
            client.not_before=now-timedelta(minutes=5);url=collector.urls('renekton','top')[1]
            raw=b'old';record=dict(url=url,status=200,sha256=hashlib.sha256(raw).hexdigest(),fetchedAt=(now-timedelta(hours=2)).isoformat())
            client.remember(url,raw,record,'transport-only');self.assertEqual(client.get(url)[0],b'fresh')

    def test_concurrent_readers_share_one_validated_response(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Event
        with tempfile.TemporaryDirectory() as folder,patch.object(collector.time,'sleep'):
            entered=Event();release=Event()
            def respond(request):
                entered.set();self.assertTrue(release.wait(3));return Response(b'payload')
            client=self.client(folder,respond);url=collector.urls('renekton','top')[1]
            with ThreadPoolExecutor(max_workers=2) as pool:
                first=pool.submit(client.get,url);self.assertTrue(entered.wait(3))
                second=pool.submit(client.get,url);release.set()
                self.assertEqual(first.result()[0],second.result()[0])
            self.assertEqual(client.opener.open.call_count,2) # one robots, one payload

    def test_acquisition_crossing_the_daily_boundary_cannot_relabel_older_cached_data_as_fresh(self):
        from urllib.robotparser import RobotFileParser
        now=datetime.now(timezone.utc)
        from schedule import ZURICH
        local=now.astimezone(ZURICH);day=local.date() if local.hour>=6 else local.date()-timedelta(days=1)
        new_target=datetime.combine(day,time(6),ZURICH);old_target=datetime.combine(day-timedelta(days=1),time(6),ZURICH)
        fetched=new_target-timedelta(minutes=1)
        with tempfile.TemporaryDirectory() as folder:
            client=collector.Fetcher(Path(folder)/'responses',not_before=old_target)
            for host in collector.HOSTS:
                rules=RobotFileParser();rules.parse(['User-agent: *','Allow: /']);client.rules[host]=rules
            for url,file in zip(collector.urls('renekton','top'),['renekton.html','renekton-team.json']):
                raw=(FIXTURES/file).read_bytes()
                client.remember(url,raw,dict(url=url,status=200,sha256=hashlib.sha256(raw).hexdigest(),fetchedAt=fetched.isoformat()),'statistics')
            client.opener.open=Mock(side_effect=AssertionError('No network expected'))
            with patch.object(collector,'catalogue_map',return_value={'renekton':58}), \
                    patch('schedule.check',side_effect=[{'dailyTarget':old_target.isoformat()},{'dailyTarget':new_target.isoformat()}]):
                with self.assertRaisesRegex(ValueError,'crossed the daily target'):
                    collector.collect(folder,candidates=['renekton:top'],fetcher=client,workers=1)
            self.assertFalse((Path(folder)/'snapshots/current.json').exists())

if __name__=='__main__':unittest.main()
