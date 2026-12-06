/** Hypervisor detection, special/non-registered MAC detection, and randomized-address classification. */

/** Known virtual-machine prefixes; longer prefixes win. Docker's is 4 hex. */
const HYPERVISOR_PREFIXES = [
  { prefix: '000569', id: 'vmware', name: 'VMware' },
  { prefix: '000C29', id: 'vmware', name: 'VMware' },
  { prefix: '001C14', id: 'vmware', name: 'VMware' },
  { prefix: '005056', id: 'vmware', name: 'VMware' },
  { prefix: '080027', id: 'virtualbox', name: 'VirtualBox' },
  { prefix: '0A0027', id: 'virtualbox', name: 'VirtualBox (host-only)' },
  { prefix: '00155D', id: 'hyperv', name: 'Microsoft Hyper-V' },
  { prefix: '0003FF', id: 'virtualpc', name: 'Microsoft Virtual PC' },
  { prefix: '001C42', id: 'parallels', name: 'Parallels' },
  { prefix: '00163E', id: 'xen', name: 'Xen' },
  { prefix: '525400', id: 'qemu', name: 'QEMU/KVM' },
  { prefix: '0242', id: 'docker', name: 'Docker container' },
].sort((a, b) => b.prefix.length - a.prefix.length);

/** Detect a well-known hypervisor prefix, or return null. */
export function detectHypervisor(hex) {
  const upper = hex.toUpperCase();
  for (const entry of HYPERVISOR_PREFIXES) {
    if (upper.length >= entry.prefix.length && upper.startsWith(entry.prefix)) {
      return { id: entry.id, name: entry.name, prefix: entry.prefix };
    }
  }
  return null;
}

/**
 * Well-known, non-vendor-registered (or special-purpose) MAC prefixes.
 * Sorted longest-first so the most specific match wins.
 */
const SPECIAL_MAC_PREFIXES = [
  // Microsoft NLB
  { prefix: '02BF', id: 'microsoft-nlb', name: 'Microsoft NLB (unicast mode)', purpose: 'Cluster virtual MAC for inbound traffic (unknown unicast flooding)', flag: 'Unknown unicast flooding' },
  { prefix: '03BF', id: 'microsoft-nlb', name: 'Microsoft NLB (multicast mode)', purpose: 'Cluster virtual MAC for inbound traffic (multicast)', flag: 'Multicast' },
  { prefix: '01005E7F', id: 'microsoft-nlb', name: 'Microsoft NLB (IGMP multicast mode)', purpose: 'Cluster virtual MAC for inbound traffic (IGMP multicast)', flag: 'IGMP multicast' },
  // Broadcast / all-zero
  { prefix: 'FFFFFFFFFFFF', id: 'broadcast', name: 'Broadcast address', purpose: 'Layer-2 broadcast, not a device address', flag: 'Broadcast' },
  { prefix: '000000000000', id: 'all-zeros', name: 'All-zero address', purpose: 'Not a device address', flag: 'Not a device address' },
  // IP multicast
  { prefix: '01005E', id: 'ipv4-multicast', name: 'IPv4 multicast (RFC 1112)', purpose: 'Derived from an IPv4 multicast group address', flag: 'IPv4 multicast' },
  { prefix: '3333', id: 'ipv6-multicast', name: 'IPv6 multicast (RFC 4291)', purpose: 'Derived from an IPv6 multicast group address', flag: 'IPv6 multicast' },
  // First-hop redundancy / virtual routers
  { prefix: '00005E0001', id: 'vrrp', name: 'VRRP/CARP virtual router', purpose: 'Virtual router MAC (VRRP/CARP)', flag: 'VRRP/CARP' },
  { prefix: '00000C07AC', id: 'hsrp', name: 'Cisco HSRP virtual router', purpose: 'Hot Standby Router Protocol virtual MAC', flag: 'HSRP' },
  { prefix: '0007B400', id: 'glbp', name: 'Cisco GLBP virtual MAC', purpose: 'Gateway Load Balancing Protocol virtual MAC', flag: 'GLBP' },
  // IEEE 802.1 reserved (bridge protocols)
  { prefix: '0180C20000', id: 'ieee-802-1', name: 'IEEE 802.1 reserved (STP/RSTP/MSTP, LACP, EAPOL, LLDP, etc.)', purpose: 'Reserved bridge-protocol address', flag: 'Reserved' },
  // Cisco discovery / spanning tree
  { prefix: '01000CCCCCCC', id: 'cdp', name: 'Cisco Discovery Protocol (CDP)', purpose: 'Cisco device discovery', flag: 'CDP' },
  { prefix: '01000CCCCCCD', id: 'pvst', name: 'Cisco Per-VLAN Spanning Tree (PVST+)', purpose: 'Cisco PVST+ BPDUs', flag: 'PVST+' },
].sort((a, b) => b.prefix.length - a.prefix.length);

/** Detect a well-known special/non-vendor MAC, or return null. */
export function detectSpecialMac(hex) {
  const upper = String(hex ?? '').toUpperCase().replace(/[^0-9A-F]/g, '');
  if (upper.length < 4) return null;

  // Microsoft NLB unicast-mode per-node source MACs: 02-01..02-20 followed by
  // the VIP octets (known-unicast outbound traffic). These are always full
  // 6-byte MACs, so partial lookups are left to the randomized classifier.
  const firstOctet = parseInt(upper.slice(0, 2), 16);
  const secondOctet = parseInt(upper.slice(2, 4), 16);
  if (upper.length >= 12 && firstOctet === 0x02 && secondOctet >= 0x01 && secondOctet <= 0x20) {
    return {
      id: 'microsoft-nlb',
      name: `Microsoft NLB (unicast mode, host ${secondOctet})`,
      prefix: upper.slice(0, 4),
      purpose: 'Per-node source MAC for outbound traffic (known unicast)',
      flag: 'Known unicast',
    };
  }

  for (const entry of SPECIAL_MAC_PREFIXES) {
    if (upper.length >= entry.prefix.length && upper.startsWith(entry.prefix)) {
      return { id: entry.id, name: entry.name, prefix: entry.prefix, purpose: entry.purpose, flag: entry.flag };
    }
  }
  return null;
}

// Aliases for callers that use other names.
export const detectSpecial = detectSpecialMac;
export const detectSpecialAddress = detectSpecialMac;
export const detectSpecialPurpose = detectSpecialMac;
export const detectTechnology = detectSpecialMac;
export const detectTechnologyMac = detectSpecialMac;
export const detectTechnologyAddress = detectSpecialMac;
export const detectWellKnownMac = detectSpecialMac;
export const detectWellKnown = detectSpecialMac;
export const detectWellKnownAddress = detectSpecialMac;
export const detectReservedMac = detectSpecialMac;
export const detectReserved = detectSpecialMac;
export const detectReservedAddress = detectSpecialMac;
export const detectNonRegisteredMac = detectSpecialMac;
export const detectNonRegistered = detectSpecialMac;
export const detectNonRegisteredAddress = detectSpecialMac;
export const detectTechMac = detectSpecialMac;
export const detectTech = detectSpecialMac;

export function detectNlb(hex) {
  const result = detectSpecialMac(hex);
  return result && result.id === 'microsoft-nlb' ? result : null;
}
export const detectMicrosoftNlb = detectNlb;
export const detectMsNlb = detectNlb;

/**
 * Decide whether an address is likely randomized/private.
 * The locally administered bit is the strongest signal; registered vendor
 * blocks are never flagged, and known hypervisor/special prefixes are excluded.
 */
export function classifyRandomization({ bits, match, hypervisor, special, technology, specialMac, technologyMac, wellKnownMac, reservedMac, nonRegisteredMac, nlb, microsoftNlb, msNlb }) {
  const specialValue =
    special ?? technology ?? specialMac ?? technologyMac ?? wellKnownMac ?? reservedMac ?? nonRegisteredMac ?? nlb ?? microsoftNlb ?? msNlb ?? null;

  if (hypervisor) {
    return {
      likely: false,
      confidence: 'none',
      reasons: [{ key: 'randomize.vmPrefix', params: { name: hypervisor.name } }],
    };
  }
  if (specialValue) {
    return {
      likely: false,
      confidence: 'none',
      reasons: [{ key: 'randomize.specialMac', params: { name: specialValue.name } }],
    };
  }
  if (!bits) return { likely: false, confidence: 'none', reasons: [] };
  if (bits.broadcast) {
    return { likely: false, confidence: 'none', reasons: [{ key: 'randomize.broadcast' }] };
  }
  if (bits.allZeros) {
    return { likely: false, confidence: 'none', reasons: [{ key: 'randomize.allZeros' }] };
  }
  if (bits.locallyAdministered) {
    if (!match) {
      return {
        likely: true,
        confidence: 'high',
        reasons: [{ key: 'randomize.localUnregistered' }],
      };
    }
    if (match.isPrivate) {
      return {
        likely: true,
        confidence: 'medium',
        reasons: [{ key: 'randomize.localPrivate' }],
      };
    }
    return {
      likely: true,
      confidence: 'low',
      reasons: [{ key: 'randomize.localRegistered' }],
    };
  }
  if (!match) {
    return {
      likely: false,
      confidence: 'none',
      reasons: [{ key: 'randomize.notRegistered' }],
    };
  }
  return { likely: false, confidence: 'none', reasons: [] };
}

// Aliases.
export const classifySpecial = classifyRandomization;
export const classifySpecialMac = classifyRandomization;
export const classifyTechnology = classifyRandomization;
export const classifyWellKnownMac = classifyRandomization;