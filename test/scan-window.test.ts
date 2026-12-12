import { SnowflakeUtil } from 'discord.js';
import { hasNoMessagesInWindow } from '../src/scan-window.js';
import { periodRange } from '../src/period.js';
import assert from 'node:assert/strict';

const { startMs, endMs } = periodRange('2026-11');
const id = (t: number) => SnowflakeUtil.generate({ timestamp: t }).toString();
const old = id(startMs - 86_400_000 * 30);
const no = (channelId: string, last: string | null) => hasNoMessagesInWindow({ id: channelId, lastMessageId: last }, startMs, endMs);

assert.equal(no(old, id(startMs - 1)), true, '最新が期間の直前なら飛ばす');
assert.equal(no(old, id(startMs)), false, '最新が期間開始ちょうどなら走査する');
assert.equal(no(old, id(endMs + 1)), false, '最新が期間より後でも、期間内にもあるかもしれないので走査する');
assert.equal(no(old, null), false, '最新が不明なら走査する');
assert.equal(no(id(endMs), id(endMs + 1)), true, '期間の後にできたチャンネルは飛ばす');
assert.equal(no(id(endMs - 1), id(endMs + 1)), false, '期間の終わり直前にできたチャンネルは走査する');
console.log('scan-window: OK');
