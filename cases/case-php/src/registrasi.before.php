<?php
function daftar(array $input): array {
    Db::insert('users', [
        'nama' => $input['nama'],
        'email' => $input['email'],
        'password' => $input['password'],
    ]);
    return ['status' => 'terdaftar'];
}
