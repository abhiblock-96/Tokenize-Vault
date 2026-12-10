/**
 * Exact BigInt implementation of TokenizeVault.sol ERC-4626 conversion math:
 * - _decimalsOffset() = 3
 * - _convertToShares: assets.mulDiv(totalSupply + 10**offset, totalAssets + 1, rounding)
 * - _convertToAssets: shares.mulDiv(totalAssets + 1, totalSupply + 10**offset, rounding)
 */

export const VIRTUAL_DECIMALS_OFFSET = 3;

export function mulDiv(x, y, denominator, rounding = 'floor') {
  if (denominator === 0n) throw new Error('Division by zero');
  const product = x * y;
  const quotient = product / denominator;
  if (rounding === 'ceil' && product % denominator !== 0n) {
    return quotient + 1n;
  }
  return quotient;
}

export function convertToShares(
  assets,
  totalAssets,
  totalSupply,
  decimalsOffset = VIRTUAL_DECIMALS_OFFSET,
  rounding = 'floor'
) {
  const virtualShares = 10n ** BigInt(decimalsOffset);
  const virtualAssets = 1n;
  return mulDiv(assets, totalSupply + virtualShares, totalAssets + virtualAssets, rounding);
}

export function convertToAssets(
  shares,
  totalAssets,
  totalSupply,
  decimalsOffset = VIRTUAL_DECIMALS_OFFSET,
  rounding = 'floor'
) {
  const virtualShares = 10n ** BigInt(decimalsOffset);
  const virtualAssets = 1n;
  return mulDiv(shares, totalAssets + virtualAssets, totalSupply + virtualShares, rounding);
}

export function parseUnitsSafe(value, decimals) {
  if (!value || typeof value !== 'string') return 0n;
  const cleaned = value.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '.' || !/^\d*\.?\d*$/.test(cleaned)) return 0n;

  const [wholePart = '0', fracPart = ''] = cleaned.split('.');
  const paddedFrac = fracPart.slice(0, decimals).padEnd(decimals, '0');
  const combined = `${wholePart || '0'}${paddedFrac}`;
  return BigInt(combined);
}

export function formatUnitsDisplay(value, decimals, maxFractionDigits = 4) {
  if (value === undefined || value === null) return '0';
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const divisor = 10n ** BigInt(decimals);
  const whole = abs / divisor;
  const fraction = abs % divisor;

  if (fraction === 0n || maxFractionDigits === 0) {
    return `${negative ? '-' : ''}${whole.toLocaleString('en-US')}`;
  }

  const fracStr = fraction
    .toString()
    .padStart(decimals, '0')
    .slice(0, maxFractionDigits)
    .replace(/0+$/, '');

  const formattedWhole = whole.toLocaleString('en-US');
  return fracStr
    ? `${negative ? '-' : ''}${formattedWhole}.${fracStr}`
    : `${negative ? '-' : ''}${formattedWhole}`;
}

export function formatUnitsRaw(value, decimals) {
  if (value === undefined || value === null) return '0';
  const divisor = 10n ** BigInt(decimals);
  const whole = value / divisor;
  const fraction = value % divisor;
  if (fraction === 0n) return whole.toString();
  const fracStr = fraction.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${whole.toString()}.${fracStr}`;
}

export function shortenAddress(addr) {
  if (!addr || addr.length < 10) return addr || '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
