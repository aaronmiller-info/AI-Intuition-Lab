const FIRST = `Amber Brave Breezy Bright Bubbly Calm Cheery Clever Cosmic Cozy Curious Dapper Daring
Dreamy Eager Fancy Fearless Fuzzy Gentle Golden Happy Hidden Honest Humble Jazzy Jolly Kind Lively
Lucky Mellow Merry Mighty Minty Nimble Noble Patient Peppy Playful Plucky Polite Quick Quiet Rapid
Rosy Sandy Silver Snappy Snowy Speedy Spry Steady Sunny Swift Tidy Trusty Upbeat Velvet Warm Witty
Zesty`.split(/\s+/);

const SECOND = `Acorn Badger Beaver Bison Canyon Cedar Comet Condor Coyote Cricket Dolphin Falcon Fern
Finch Fox Gecko Heron Juniper Kestrel Koala Lark Lemur Lynx Mango Maple Marmot Meadow Moose Narwhal
Otter Owl Panda Pebble Pelican Penguin Pine Plum Puffin Quail Rabbit Raven River Robin Salmon Seal
Sparrow Squirrel Sunrise Tiger Toucan Trout Tulip Turtle Walrus Willow Wombat Wren Yak Yucca
Zebra`.split(/\s+/);

export function randomNickname(): string {
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]!;
  return `${pick(FIRST)} ${pick(SECOND)}`;
}
