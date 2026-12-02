import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { actionRecord } from "./lib/actionReason.mjs";

function getDb() {
  if (!db) {
    throw new Error(
      "Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_* environment variables.",
    );
  }

  return db;
}

function sortDocuments(items) {
  return [...items].sort((left, right) => {
    const leftCreatedAt = Number(left.data.createdAt) || 0;
    const rightCreatedAt = Number(right.data.createdAt) || 0;

    if (leftCreatedAt !== rightCreatedAt) {
      return rightCreatedAt - leftCreatedAt;
    }

    const leftName = String(left.data.name || left.id).toLowerCase();
    const rightName = String(right.data.name || right.id).toLowerCase();
    return leftName.localeCompare(rightName);
  });
}

function handleSubscriptionError(collectionName, error) {
  const message = `Firestore subscription failed for collection "${collectionName}".`;
  if (error?.code === "permission-denied") {
    console.warn(message, error);
    return;
  }
  console.error(message, error);
}

export function subscribeCollection(collectionName, onData, onError) {
  const collectionRef = collection(getDb(), collectionName);

  return onSnapshot(
    collectionRef,
    (snapshot) => {
      const documents = snapshot.docs.map((snapshotDocument) => ({
        id: snapshotDocument.id,
        data: snapshotDocument.data(),
      }));

      onData(sortDocuments(documents));
    },
    (error) => {
      handleSubscriptionError(collectionName, error);
      onError?.(error);
    },
  );
}

export async function fetchCollection(collectionName) {
  const collectionRef = collection(getDb(), collectionName);
  const snapshot = await getDocs(collectionRef);
  const documents = snapshot.docs.map((snapshotDocument) => ({
    id: snapshotDocument.id,
    data: snapshotDocument.data(),
  }));
  return sortDocuments(documents);
}

export function subscribeCollectionQuery(
  collectionName,
  options,
  onData,
) {
  const collectionRef = collection(getDb(), collectionName);
  const constraints = [];
  const whereClauses = Array.isArray(options?.whereClauses)
    ? options.whereClauses
    : [];

  for (const clause of whereClauses) {
    if (!clause || !clause.field || !clause.op) continue;
    constraints.push(where(clause.field, clause.op, clause.value));
  }

  if (options?.orderByField) {
    constraints.push(
      orderBy(options.orderByField, options.orderDirection || "desc"),
    );
  }

  if (Number.isFinite(Number(options?.limitCount)) && Number(options.limitCount) > 0) {
    constraints.push(limit(Number(options.limitCount)));
  }

  const source = constraints.length
    ? query(collectionRef, ...constraints)
    : collectionRef;

  return onSnapshot(
    source,
    (snapshot) => {
      const documents = snapshot.docs.map((snapshotDocument) => ({
        id: snapshotDocument.id,
        data: snapshotDocument.data(),
      }));

      onData(sortDocuments(documents));
    },
    (error) => handleSubscriptionError(collectionName, error),
  );
}

export async function createDocument(collectionName, payload) {
  const collectionRef = collection(getDb(), collectionName);
  const documentRef = await addDoc(collectionRef, payload);
  return documentRef.id;
}

export async function replaceDocument(collectionName, id, payload) {
  const documentRef = doc(getDb(), collectionName, id);
  if (!["tasks", "members"].includes(collectionName)) {
    await setDoc(documentRef, payload);
    return;
  }
  // Profile and task editors can carry stale snapshots. Keep fields owned by
  // time and availability transactions when saving ordinary edits.
  await runTransaction(getDb(), async (transaction) => {
    const snapshot = await transaction.get(documentRef);
    const next = { ...payload };
    const protectedFields = collectionName === "tasks"
      ? ["trackedSeconds", "trackedEntryCount"]
      : ["weeklyMeetingTime", "meetingTimeTemplate", "leavePeriods"];
    for (const field of protectedFields) {
      delete next[field];
      if (snapshot.exists() && snapshot.data()[field] !== undefined) next[field] = snapshot.data()[field];
    }
    transaction.set(documentRef, next);
  });
}

export async function updateDocument(collectionName, id, payload) {
  await updateDoc(doc(getDb(), collectionName, id), payload);
}

export async function updateDocumentsAtomically(operations) {
  if (!Array.isArray(operations) || operations.length === 0) return;
  if (operations.length > 500) {
    throw new Error("Too many documents to update in one operation.");
  }

  const database = getDb();
  const batch = writeBatch(database);
  operations.forEach(({ collectionName, id, payload }) => {
    batch.update(doc(database, collectionName, id), payload);
  });
  await batch.commit();
}

export async function deleteDocument(collectionName, id, reason) {
  const entry = actionRecord('delete', reason, auth?.currentUser?.uid);
  const database = getDb();
  const target = doc(database, collectionName, id);
  const batch = writeBatch(database);
  // Firestore keeps subcollections after their parent is removed. Commit the
  // reason and deletion atomically so no deletion can silently lose its context.
  batch.set(doc(collection(target, 'activity')), entry);
  batch.delete(target);
  await batch.commit();
}

export async function deleteDocumentsWhereBefore(
  collectionName,
  field,
  cutoffTs,
  maxDelete = 100,
  reason,
) {
  const collectionRef = collection(getDb(), collectionName);
  const snapshot = await getDocs(
    query(
      collectionRef,
      where(field, "<", Number(cutoffTs) || 0),
      limit(Math.max(1, Number(maxDelete) || 100)),
    ),
  );

  if (snapshot.empty) return 0;

  await Promise.all(snapshot.docs.map((row) => deleteDocument(collectionName, row.id, reason)));
  return snapshot.docs.length;
}

export function subscribeDocument(collectionName, id, onData) {
  return onSnapshot(
    doc(getDb(), collectionName, id),
    (snapshot) => onData(snapshot.exists() ? { id: snapshot.id, data: snapshot.data() } : null),
    (error) => {
      onData(null);
      console.warn(`Firestore subscription failed for document "${collectionName}/${id}".`, error);
    },
  );
}

// Apply discussion and review changes against the latest document, preserving concurrent edits.
export async function transformDocument(collectionName,id,transform) {
 const ref=doc(getDb(),collectionName,id);
 return runTransaction(getDb(),async transaction=>{
  const snapshot=await transaction.get(ref);
  if(!snapshot.exists())throw new Error('This item is no longer available.');
  transaction.update(ref,transform(snapshot.data()));
 });
}

export async function convertProposalToProject(id,kind) {
 const proposalRef=doc(getDb(),'backlogItems',id), projectRef=doc(getDb(),'projects',`proposal-${id}`);
 return runTransaction(getDb(),async transaction=>{
  const snapshot=await transaction.get(proposalRef);
  if(!snapshot.exists())throw new Error('Proposal unavailable.');
  const data=snapshot.data();
  if(data.projectIdCreated)return data.projectIdCreated;
  if(data.status!=='Approved')throw new Error('Approve the current proposal revision first.');
  transaction.set(projectRef,{name:data.text,kind,status:'Planning',priority:'Normal',description:data.why,proposalId:id,proposalRevision:data.revision||1,budget:Number(data.budget)||0,estimatedHours:Number(data.hours)||0,maxHours:Number(data.hours)||null,budgetCurrency:"TWD",projectedHourlyWage:["Internal","Admin"].includes(kind)?200:null,staffing:[],stages:[],stagePlans:[],createdAt:Date.now(),updatedAt:Date.now()});
  transaction.update(proposalRef,{projectIdCreated:projectRef.id,status:'Project created',updatedAt:Date.now()});
  return projectRef.id;
 });
}
