const params = new URLSearchParams(location.search);

export const flags = {
  nosw: params.has('nosw'),
  debug: params.has('debug'),
  selftest: params.has('selftest'),
};
