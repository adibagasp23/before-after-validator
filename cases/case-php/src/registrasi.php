<?php
function rapikanNama(string $nama): string {
    return trim($nama);
}
function daftar(array $input): array {
    Db::insert('users', [
        'nama' => rapikanNama($input['nama']),
        'email' => $input['email'],
        'password' => $input['password'],
    ]);
    return ['status' => 'terdaftar'];
}
