import { isHex, sha256 } from './crypto'
import type { Hash } from './model'

const leaf = (id: Hash) => sha256(JSON.stringify(['blockverse/merkle/leaf/v1', id]))
const pair = (left: Hash, right: Hash) => sha256(JSON.stringify(['blockverse/merkle/pair/v1', left, right]))
const commit = (count: number, top: Hash | null) => sha256(JSON.stringify(['blockverse/merkle/root/v1', count, top]))

export async function merkleTree(ids: readonly Hash[]) {
  if (ids.some((id) => !isHex(id, 64))) throw new Error('Merkle leaves must be transaction identifiers.')
  let level = await Promise.all(ids.map(leaf))
  const levels = [level]
  while (level.length > 1) {
    const next: Promise<Hash>[] = []
    for (let index = 0; index < level.length; index += 2) {
      const left = level[index]
      if (left) next.push(pair(left, level[index + 1] ?? left))
    }
    level = await Promise.all(next)
    levels.push(level)
  }
  return { levels, root: await commit(ids.length, level[0] ?? null) }
}

export interface MerkleProof { readonly index: number; readonly count: number; readonly siblings: readonly Hash[] }

export async function merkleProof(ids: readonly Hash[], index: number): Promise<MerkleProof> {
  if (!Number.isInteger(index) || index < 0 || index >= ids.length) throw new Error('No transaction at the requested leaf.')
  const tree = await merkleTree(ids)
  let position = index
  const siblings = tree.levels.slice(0, -1).map((level) => {
    const sibling = level[position % 2 ? position - 1 : position + 1] ?? level[position]
    if (!sibling) throw new Error('Missing Merkle sibling.')
    position = Math.floor(position / 2)
    return sibling
  })
  return { index, count: ids.length, siblings }
}

export async function verifyMerkleProof(id: Hash, proof: MerkleProof, root: Hash): Promise<boolean> {
  const { index, count, siblings } = proof
  if (!isHex(id, 64) || !isHex(root, 64) || !Number.isSafeInteger(count) || count < 1
    || !Number.isSafeInteger(index) || index < 0 || index >= count || siblings.length !== Math.ceil(Math.log2(count))) return false
  let hash = await leaf(id)
  let width = count
  let position = index
  for (const sibling of siblings) {
    if (!isHex(sibling, 64) || (position % 2 === 0 && position + 1 === width && sibling !== hash)) return false
    hash = position % 2 ? await pair(sibling, hash) : await pair(hash, sibling)
    position = Math.floor(position / 2)
    width = Math.ceil(width / 2)
  }
  return await commit(count, hash) === root
}
