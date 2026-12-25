hitung_harga(){ d=$(( $1 * $2 / 100 )); [ "$3" = true ] && d=$((d+5000)); db_insert log_harga "$1" "$d"; echo $(( $1-d )); }
