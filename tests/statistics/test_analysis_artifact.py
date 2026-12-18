import gzip
import hashlib
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'scripts/statistics'))
from analysis_artifact import generate, publish_artifact
from artifact_storage import prune
from pipeline import encoded, build
from publish import publish
from test_pipeline import fixture, publication_fixture

MODEL={'k':625,'method':'normal-normal-v1'}
META={'snapshotId':'a'*64}
CAT={'schemaVersion':1,'entries':[{'championId':'58','role':'Top','games':1}]}

def pair(relation='vs', candidate='58',role='Top',other='122',other_role='Top',delta=-8,games=625):
    return dict(relation=relation,candidateChampionId=candidate,candidateRole=role,otherChampionId=other,otherRole=other_role,delta2=delta,games=games)

def artifact(folder, groups, model=MODEL):
    Path(folder,'role-catalogue.json').write_bytes(encoded(CAT))
    return generate(folder,{'metadata':META},groups,model)


def inspect(a):
    raw=gzip.decompress(a['bytes']);size=struct.unpack_from('<I',raw,8)[0];h=json.loads(raw[12:12+size]);start=(12+size+7)//8*8;n=len(h['championIds'])*5;t=n*(n-1)//2
    def at(champion,role,other,other_role,relation):
        i=h['roles'].index(role)*len(h['championIds'])+h['championIds'].index(champion);j=h['roles'].index(other_role)*len(h['championIds'])+h['championIds'].index(other);lo,hi=sorted((i,j));p=lo*(2*n-lo-1)//2+hi-lo-1
        r=0 if relation=='with' else 1
        return struct.unpack_from('<d',raw,start+r*t*8+p*8)[0],raw[start+t*16+r*t+p]
    return h,at


class ArtifactTests(unittest.TestCase):
    def test_complete_roles_binary_float64_masks_and_stable_compression(self):
        with tempfile.TemporaryDirectory() as folder:
            a=artifact(folder,{'58:Top':[pair(),pair('with',other='64',other_role='Jungle',delta=0)]})
            b=artifact(folder,{'58:Top':[pair(),pair('with',other='64',other_role='Jungle',delta=0)]})
            self.assertEqual(a['bytes'],b['bytes']);self.assertEqual(hashlib.sha256(a['bytes']).hexdigest(),a['descriptor']['sha256'])
            h,at=inspect(a);self.assertEqual(len(h['championIds'])*5,865);self.assertEqual(h['catalogue'],CAT)
            self.assertEqual(at('58','Top','122','Top','vs'),(-2,1))
            value,mask=at('58','Top','64','Jungle','with');self.assertEqual(value,0);self.assertNotEqual(mask,0)
            self.assertEqual(at('888','Jungle','58','Top','vs'),(0,0))

    def test_both_directions_are_adjusted_once_before_consolidation(self):
        with tempfile.TemporaryDirectory() as folder:
            a=artifact(folder,{'58:Top':[pair()], '122:Top':[pair(candidate='122',other='58',delta=6,games=1250)]})
            self.assertEqual(inspect(a)[1]('58','Top','122','Top','vs'),(-4,3))
            a=artifact(folder,{'58:Top':[pair()]},{'k':None})
            self.assertEqual(inspect(a)[1]('58','Top','122','Top','vs'),(0,1))

    def test_null_and_zero_game_directions_remain_missing(self):
        with tempfile.TemporaryDirectory() as folder:
            a=artifact(folder,{'58:Top':[pair(delta=None)]});self.assertEqual(inspect(a)[1]('58','Top','122','Top','vs'),(0,0))
            a=artifact(folder,{'58:Top':[pair(games=0)]});self.assertEqual(inspect(a)[1]('58','Top','122','Top','vs'),(0,0))

    def test_data_upload_precedes_manifest_and_storage_failure_is_nonfatal_to_publication(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder,'role-catalogue.json').write_bytes(encoded(CAT));calls=[]
            class Store:
                def ensure_bucket(self):calls.append('bucket')
                def put(self,key,*args):calls.append(key)
            with patch('artifact_storage.Storage',return_value=Store()):publish_artifact(folder,{'metadata':META},{'58:Top':[pair()]},MODEL)
            self.assertTrue(calls[1].endswith('.bin.gz'));self.assertTrue(calls[2].endswith('manifest.json'))
        with tempfile.TemporaryDirectory() as folder:
            doc=publication_fixture();m=build(doc,folder);queries=[]
            def fail(*args):
                self.assertIn('commit;',queries[-1]);raise RuntimeError('storage unavailable')
            result=publish(Path(folder)/m['metadata']['snapshotId'],lambda q:queries.append(q) or [],artifact_publish=fail)
            self.assertEqual(result['analysisArtifact']['status'],'unavailable');self.assertIn('statistics_current',queries[-1])

    def test_missing_role_catalogue_is_a_safe_legacy_case(self):
        with tempfile.TemporaryDirectory() as folder:
            with self.assertRaisesRegex(ValueError,'catalogue'):generate(folder,{'metadata':META},{},MODEL)

    def test_cleanup_only_removes_known_objects_for_deleted_snapshots(self):
        live='a'*64;gone='b'*64;deleted=[]
        class Store:
            def list(self,prefix):
                if not prefix:return [{'name':live},{'name':gone},{'name':'other-folder'}]
                return [{'name':'manifest.json'},{'name':'analysis-'+'c'*64+'.bin.gz'},{'name':'unrelated.txt'}]
            def remove(self,keys):deleted.extend(keys)
        result=prune(lambda q:[{'id':live}] if live in q else [],Store())
        self.assertEqual(result['removedObjects'],2);self.assertTrue(all(k.startswith(gone+'/v1/') for k in deleted))

class BackfillTests(unittest.TestCase):
    def test_backfill_verifies_full_identity_and_only_reads_existing_snapshot(self):
        from backfill_analysis import backfill
        from pipeline import verify
        from role_catalogue import document, entry
        with tempfile.TemporaryDirectory() as folder:
            data=fixture();data['fictional']=False;data['roleCatalogue']=document([entry('58','Top',100,1,12000)])
            m=build(data,folder);_,groups=verify(Path(folder)/m['metadata']['snapshotId']);queries=[];uploads=[]
            def execute(q):
                queries.append(q)
                if 'select snapshot_id' in q:return [{'snapshot_id':m['metadata']['snapshotId']}]
                if 'select metadata' in q:return [{'metadata_json':encoded(m['metadata']).decode()}]
                if 'select model' in q:return [{'model':MODEL}]
                if 'select catalogue' in q:return [{'catalogue':data['roleCatalogue']}]
                if 'select candidate_key,pairs' in q:return [dict(candidate_key=k,pairs_json=encoded(v).decode()) for k,v in groups.items()]
                if 'select candidate_key' in q:return [dict(candidate_key=k) for k in sorted(groups)]
                self.fail(q)
            def upload(directory,manifest,loaded,model):
                uploads.append(loaded);self.assertEqual(model,MODEL);self.assertEqual(manifest['metadata'],m['metadata']);return {'status':'available'}
            self.assertEqual(backfill(execute=execute,upload=upload),{'status':'available'})
            self.assertTrue(all(q.startswith('select ') for q in queries));self.assertEqual(uploads,[groups])
            groups[next(iter(groups))][0]['delta2']=99
            with self.assertRaisesRegex(ValueError,'identity mismatch'):backfill(execute=execute,upload=lambda *args:self.fail('Must not upload corrupt data'))
